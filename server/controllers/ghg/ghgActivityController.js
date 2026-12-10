const crypto = require('crypto');
const {
  getGhgActivityCategoryModel,
  getGhgActivityRecordModel,
  getGhgApprovalRecordModel,
  getGhgImportBatchModel,
  getGhgCalculationResultModel,
} = require('../../models/ghg');
const { ensureGhgDefaults } = require('../../services/ghg/ghgSeedService');
const { calculateEmissionForRecord, getUnitConversionFactor } = require('../../services/ghg/ghgCalculationService');
const {
  computeFileHash,
  buildDuplicateFingerprint,
  parseExcelBuffer,
  validateAndPreviewRows,
  generateTemplateWorkbook,
  generateErrorWorkbook,
} = require('../../services/ghg/ghgExcelService');
const { logGhgEvent } = require('../../services/ghg/ghgAuditService');
const {
  getActorInfo,
  isSupervisorRole,
  canReviewOrApprove,
  canManageFactorsAndCategories,
  computeFinancialYear,
  buildScopedFilter,
  resolveTargetUnit,
  getUnitDisplayName,
} = require('./ghgHelpers');
const { isCompanyAdmin, enforceUnitMatch } = require('../../middleware/auth');

const ALLOWED_DOC_MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
];

function extractAttachment(file) {
  if (!file || !file.buffer) return null;
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Supporting document exceeds 10MB limit.');
  }
  const mime = file.mimetype || 'application/octet-stream';
  if (!ALLOWED_DOC_MIMES.includes(mime) && !mime.startsWith('image/')) {
    throw new Error(`Unsupported supporting document type: ${mime}`);
  }
  return {
    fileName: file.originalname || 'attachment',
    mimeType: mime,
    size: file.size || file.buffer.length,
    dataUrl: `data:${mime};base64,${file.buffer.toString('base64')}`,
  };
}

// ==========================================
// 1. ACTIVITY CATEGORIES
// ==========================================
exports.getCategories = async (req, res) => {
  try {
    await ensureGhgDefaults(req.companyDb);
    const CategoryModel = getGhgActivityCategoryModel(req.companyDb);
    const filter = {};
    if (req.query.scope) filter.scope = req.query.scope;
    if (req.query.includeInactive !== 'true') filter.isActive = true;

    const categories = await CategoryModel.find(filter).sort({ scope: 1, name: 1 }).lean();
    res.json({ success: true, categories });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createCategory = async (req, res) => {
  try {
    if (!canManageFactorsAndCategories(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Admins can configure GHG categories.' });
    }
    const CategoryModel = getGhgActivityCategoryModel(req.companyDb);
    const actor = getActorInfo(req);
    const { name, scope, allowedUnits, defaultUnit, requiresSupplier, requiresReferenceNumber, requiresSupportingDoc, description } = req.body;

    if (!name || !scope || !defaultUnit) {
      return res.status(400).json({ success: false, message: 'Name, scope, and default unit are required.' });
    }

    const code = `${scope}_${String(name).trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 24)}`;
    const unitsList = Array.isArray(allowedUnits) && allowedUnits.length ? allowedUnits : [defaultUnit];
    if (!unitsList.includes(defaultUnit)) unitsList.unshift(defaultUnit);

    const cat = await CategoryModel.create({
      code,
      name: String(name).trim(),
      scope,
      allowedUnits: unitsList,
      defaultUnit: String(defaultUnit).trim(),
      requiresSupplier: Boolean(requiresSupplier),
      requiresReferenceNumber: Boolean(requiresReferenceNumber),
      requiresSupportingDoc: Boolean(requiresSupportingDoc),
      description: String(description || '').trim(),
      isSystemDefault: false,
      isActive: true,
      createdBy: actor.userId,
      updatedBy: actor.userId,
    });

    await logGhgEvent({
      req,
      action: 'CATEGORY_CREATED',
      entityType: 'CATEGORY',
      entityId: String(cat._id),
      entityLabel: cat.name,
      newValues: cat.toObject(),
      details: `Created GHG category '${cat.name}' under ${cat.scope}`,
    });

    res.status(201).json({ success: true, category: cat });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ success: false, message: 'Category already exists for this scope.' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateCategory = async (req, res) => {
  try {
    if (!canManageFactorsAndCategories(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Admins can configure GHG categories.' });
    }
    const CategoryModel = getGhgActivityCategoryModel(req.companyDb);
    const actor = getActorInfo(req);
    const existing = await CategoryModel.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Category not found.' });
    }

    const prev = existing.toObject();
    const fields = ['allowedUnits', 'defaultUnit', 'requiresSupplier', 'requiresReferenceNumber', 'requiresSupportingDoc', 'description', 'isActive'];
    fields.forEach((f) => {
      if (req.body[f] !== undefined) existing[f] = req.body[f];
    });
    existing.updatedBy = actor.userId;
    await existing.save();

    await logGhgEvent({
      req,
      action: 'CATEGORY_UPDATED',
      entityType: 'CATEGORY',
      entityId: String(existing._id),
      entityLabel: existing.name,
      previousValues: prev,
      newValues: existing.toObject(),
      details: `Updated GHG category '${existing.name}'`,
    });

    res.json({ success: true, category: existing });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 2. ACTIVITY RECORDS CRUD
// ==========================================
exports.getActivities = async (req, res) => {
  try {
    await ensureGhgDefaults(req.companyDb);
    const RecordModel = getGhgActivityRecordModel(req.companyDb);
    const filter = buildScopedFilter(req);

    if (req.query.scope) filter.scope = req.query.scope;
    if (req.query.department && !isSupervisorRole(req.user)) filter.department = req.query.department;
    if (req.query.reportingYear) filter.reportingYear = Number(req.query.reportingYear);
    if (req.query.reportingMonth) filter.reportingMonth = Number(req.query.reportingMonth);
    if (req.query.financialYear) filter.financialYear = req.query.financialYear;
    if (req.query.approvalStatus) filter.approvalStatus = req.query.approvalStatus;
    if (req.query.activityCategory) filter.activityCategory = req.query.activityCategory;
    if (req.query.search) {
      const rx = new RegExp(req.query.search, 'i');
      filter.$or = [
        { recordNumber: rx },
        { activityName: rx },
        { activityCategory: rx },
        { department: rx },
        { supplierOrSource: rx },
        { referenceNumber: rx },
      ];
    }

    const records = await RecordModel.find(filter)
      .select('-supportingDocument.dataUrl')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, records });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getActivityById = async (req, res) => {
  try {
    const RecordModel = getGhgActivityRecordModel(req.companyDb);
    const CalcModel = getGhgCalculationResultModel(req.companyDb);
    const ApprovalModel = getGhgApprovalRecordModel(req.companyDb);

    const record = await RecordModel.findById(req.params.id).lean();
    if (!record || record.isArchived) {
      return res.status(404).json({ success: false, message: 'GHG activity record not found.' });
    }
    if (!enforceUnitMatch(record.unitId, req, res)) return;
    if (isSupervisorRole(req.user) && req.user.department && record.department !== req.user.department) {
      return res.status(403).json({ success: false, message: 'Access denied for this department record.' });
    }

    const calculations = await CalcModel.find({ activityRecordId: String(record._id) }).sort({ createdAt: -1 }).lean();
    const approvals = await ApprovalModel.find({ activityRecordId: String(record._id) }).sort({ actionTimestamp: -1 }).lean();

    res.json({ success: true, record, calculations, approvals });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createActivity = async (req, res) => {
  try {
    await ensureGhgDefaults(req.companyDb);
    const CategoryModel = getGhgActivityCategoryModel(req.companyDb);
    const RecordModel = getGhgActivityRecordModel(req.companyDb);
    const ApprovalModel = getGhgApprovalRecordModel(req.companyDb);
    const actor = getActorInfo(req);

    const {
      unitId,
      department,
      reportingMonth,
      reportingYear,
      recordDate,
      scope,
      scope2Method,
      activityCategory,
      activityName,
      quantity,
      measurementUnit,
      supplierOrSource,
      referenceNumber,
      productionOutputUnits,
      remarks,
      submitImmediately,
    } = req.body;

    const resolvedUnit = resolveTargetUnit(req, unitId);
    const resolvedDept = isSupervisorRole(req.user) && actor.department ? actor.department : String(department || '').trim();

    if (!resolvedDept || !reportingMonth || !reportingYear || !recordDate || !scope || !activityCategory || !activityName || quantity === undefined || !measurementUnit) {
      return res.status(400).json({ success: false, message: 'Missing required GHG activity fields.' });
    }

    const numQty = Number(quantity);
    if (Number.isNaN(numQty) || numQty <= 0) {
      return res.status(400).json({ success: false, message: 'Quantity must be a positive number.' });
    }

    const cat = await CategoryModel.findOne({ scope, name: activityCategory, isActive: true }).lean();
    if (!cat) {
      return res.status(400).json({ success: false, message: `Invalid category '${activityCategory}' for ${scope}.` });
    }

    const unitOk = cat.allowedUnits.some(
      (u) => u.toLowerCase() === String(measurementUnit).trim().toLowerCase() || getUnitConversionFactor(measurementUnit, u) !== null
    );
    if (!unitOk) {
      return res.status(400).json({
        success: false,
        message: `Unit '${measurementUnit}' is not valid for '${cat.name}'. Allowed: ${cat.allowedUnits.join(', ')}.`,
      });
    }

    if (cat.requiresSupplier && !String(supplierOrSource || '').trim()) {
      return res.status(400).json({ success: false, message: `Supplier/Source is required for ${cat.name}.` });
    }
    if (cat.requiresReferenceNumber && !String(referenceNumber || '').trim()) {
      return res.status(400).json({ success: false, message: `Reference Number is required for ${cat.name}.` });
    }

    let attachment = null;
    if (req.file) {
      attachment = extractAttachment(req.file);
    }
    if (cat.requiresSupportingDoc && !attachment && submitImmediately === 'true') {
      return res.status(400).json({ success: false, message: `Supporting document is required to submit ${cat.name}.` });
    }

    const fingerprint = buildDuplicateFingerprint({
      unitId: resolvedUnit,
      department: resolvedDept,
      reportingMonth,
      reportingYear,
      scope,
      activityCategory: cat.name,
      activityName,
      quantity: numQty,
      measurementUnit,
      referenceNumber,
    });

    const dup = await RecordModel.findOne({ duplicateFingerprint: fingerprint, isArchived: false }).lean();
    if (dup) {
      return res.status(409).json({
        success: false,
        message: `Duplicate GHG activity detected (matches ${dup.recordNumber}).`,
      });
    }

    const recordNumber = `GHG-${reportingYear}${String(reportingMonth).padStart(2, '0')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const isSubmitting = submitImmediately === true || submitImmediately === 'true';
    const initialStatus = isSubmitting ? 'Submitted' : 'Draft';

    const newRecord = await RecordModel.create({
      recordNumber,
      unitId: resolvedUnit,
      unitName: getUnitDisplayName(resolvedUnit),
      department: resolvedDept,
      reportingMonth: Number(reportingMonth),
      reportingYear: Number(reportingYear),
      financialYear: computeFinancialYear(reportingMonth, reportingYear),
      recordDate: new Date(recordDate),
      scope,
      scope2Method: scope === 'SCOPE_2' ? (scope2Method || 'LOCATION_BASED') : 'N/A',
      activityCategory: cat.name,
      activityName: String(activityName).trim(),
      quantity: numQty,
      measurementUnit: String(measurementUnit).trim(),
      supplierOrSource: String(supplierOrSource || '').trim(),
      referenceNumber: String(referenceNumber || '').trim(),
      supportingDocument: attachment || { fileName: '', mimeType: '', size: 0, dataUrl: '' },
      productionOutputUnits: productionOutputUnits ? Number(productionOutputUnits) : null,
      remarks: String(remarks || '').trim(),
      approvalStatus: initialStatus,
      submittedBy: isSubmitting ? actor.userId : null,
      submittedByName: isSubmitting ? actor.userName : '',
      submittedAt: isSubmitting ? new Date() : null,
      sourceType: 'MANUAL',
      duplicateFingerprint: fingerprint,
      createdBy: actor.userId,
      createdByName: actor.userName,
      createdByRole: actor.userRole,
      updatedBy: actor.userId,
      updatedByName: actor.userName,
    });

    // Run calculation engine
    const calcResult = await calculateEmissionForRecord(newRecord, {
      companyDb: req.companyDb,
      user: req.user,
    });

    if (isSubmitting) {
      await ApprovalModel.create({
        approvalId: `APR-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        activityRecordId: String(newRecord._id),
        recordNumber: newRecord.recordNumber,
        unitId: newRecord.unitId,
        department: newRecord.department,
        action: 'SUBMITTED',
        previousStatus: 'Draft',
        newStatus: 'Submitted',
        actorId: actor.userId,
        actorName: actor.userName,
        actorRole: actor.userRole,
        comments: 'Initial submission on creation.',
      });
    }

    await logGhgEvent({
      req,
      action: isSubmitting ? 'ACTIVITY_CREATED_AND_SUBMITTED' : 'ACTIVITY_DRAFT_CREATED',
      entityType: 'ACTIVITY_RECORD',
      entityId: String(newRecord._id),
      entityLabel: newRecord.recordNumber,
      unitId: newRecord.unitId,
      department: newRecord.department,
      newValues: {
        recordNumber: newRecord.recordNumber,
        scope: newRecord.scope,
        category: newRecord.activityCategory,
        quantity: newRecord.quantity,
        unit: newRecord.measurementUnit,
        status: initialStatus,
      },
      details: `Created GHG record ${newRecord.recordNumber} (${initialStatus})`,
    });

    if (attachment) {
      await logGhgEvent({
        req,
        action: 'ATTACHMENT_UPLOADED',
        entityType: 'ATTACHMENT',
        entityId: String(newRecord._id),
        entityLabel: attachment.fileName,
        unitId: newRecord.unitId,
        department: newRecord.department,
        details: `Uploaded supporting document '${attachment.fileName}' for ${newRecord.recordNumber}`,
      });
    }

    const refreshed = await RecordModel.findById(newRecord._id).select('-supportingDocument.dataUrl').lean();
    res.status(201).json({
      success: true,
      record: refreshed,
      calculation: calcResult.calculation || null,
      calculationWarning: calcResult.success ? null : calcResult.error,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.updateActivity = async (req, res) => {
  try {
    const RecordModel = getGhgActivityRecordModel(req.companyDb);
    const actor = getActorInfo(req);
    const record = await RecordModel.findById(req.params.id);

    if (!record || record.isArchived) {
      return res.status(404).json({ success: false, message: 'GHG record not found.' });
    }
    if (!enforceUnitMatch(record.unitId, req, res)) return;

    // Approved records cannot be silently edited
    if (record.approvalStatus === 'Approved') {
      return res.status(403).json({
        success: false,
        message: 'Approved GHG records are locked and cannot be edited directly.',
      });
    }

    if (!['Draft', 'Rejected'].includes(record.approvalStatus) && !isCompanyAdmin(req.user)) {
      return res.status(403).json({
        success: false,
        message: `Cannot edit record while status is '${record.approvalStatus}'.`,
      });
    }

    const prevSnapshot = {
      quantity: record.quantity,
      measurementUnit: record.measurementUnit,
      activityCategory: record.activityCategory,
      activityName: record.activityName,
      supplierOrSource: record.supplierOrSource,
      referenceNumber: record.referenceNumber,
      remarks: record.remarks,
    };

    const updatable = [
      'department',
      'reportingMonth',
      'reportingYear',
      'recordDate',
      'scope',
      'scope2Method',
      'activityCategory',
      'activityName',
      'quantity',
      'measurementUnit',
      'supplierOrSource',
      'referenceNumber',
      'productionOutputUnits',
      'remarks',
    ];
    updatable.forEach((f) => {
      if (req.body[f] !== undefined) record[f] = req.body[f];
    });
    if (req.file) {
      record.supportingDocument = extractAttachment(req.file);
    }

    record.financialYear = computeFinancialYear(record.reportingMonth, record.reportingYear);
    record.duplicateFingerprint = buildDuplicateFingerprint(record);
    record.revisionCount = (record.revisionCount || 0) + 1;
    record.revisions.push({
      revisionNumber: record.revisionCount,
      changedBy: actor.userId,
      changedByName: actor.userName,
      reason: req.body.revisionReason || 'Record updated prior to approval',
      previousSnapshot: prevSnapshot,
    });
    record.updatedBy = actor.userId;
    record.updatedByName = actor.userName;

    await record.save();

    await calculateEmissionForRecord(record, {
      companyDb: req.companyDb,
      user: req.user,
    });

    await logGhgEvent({
      req,
      action: 'ACTIVITY_UPDATED',
      entityType: 'ACTIVITY_RECORD',
      entityId: String(record._id),
      entityLabel: record.recordNumber,
      unitId: record.unitId,
      department: record.department,
      previousValues: prevSnapshot,
      newValues: {
        quantity: record.quantity,
        measurementUnit: record.measurementUnit,
        activityName: record.activityName,
      },
      details: `Updated GHG record ${record.recordNumber} (Rev #${record.revisionCount})`,
    });

    const refreshed = await RecordModel.findById(record._id).select('-supportingDocument.dataUrl').lean();
    res.json({ success: true, record: refreshed });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.archiveActivity = async (req, res) => {
  try {
    const RecordModel = getGhgActivityRecordModel(req.companyDb);
    const actor = getActorInfo(req);
    const record = await RecordModel.findById(req.params.id);
    if (!record || record.isArchived) {
      return res.status(404).json({ success: false, message: 'GHG record not found.' });
    }
    if (!enforceUnitMatch(record.unitId, req, res)) return;
    if (record.approvalStatus === 'Approved') {
      return res.status(403).json({ success: false, message: 'Approved records cannot be deleted or archived.' });
    }
    if (record.approvalStatus !== 'Draft' && !isCompanyAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Draft records can be archived.' });
    }

    record.isArchived = true;
    record.updatedBy = actor.userId;
    await record.save();

    await logGhgEvent({
      req,
      action: 'ACTIVITY_ARCHIVED',
      entityType: 'ACTIVITY_RECORD',
      entityId: String(record._id),
      entityLabel: record.recordNumber,
      unitId: record.unitId,
      department: record.department,
      details: `Soft-archived GHG record ${record.recordNumber}`,
    });

    res.json({ success: true, message: 'Record archived successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 3. VERIFICATION & APPROVAL WORKFLOW
// ==========================================
async function transitionWorkflow(req, res, { allowedFrom, newStatus, actionName, requireReviewer = false, preventSelfApprove = false }) {
  try {
    const RecordModel = getGhgActivityRecordModel(req.companyDb);
    const ApprovalModel = getGhgApprovalRecordModel(req.companyDb);
    const CalcModel = getGhgCalculationResultModel(req.companyDb);
    const actor = getActorInfo(req);

    const record = await RecordModel.findById(req.params.id);
    if (!record || record.isArchived) {
      return res.status(404).json({ success: false, message: 'GHG activity record not found.' });
    }
    if (!enforceUnitMatch(record.unitId, req, res)) return;

    if (requireReviewer && !canReviewOrApprove(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Environmental Officers (Auditors) or Compliance Managers (Admins) can perform this action.' });
    }

    if (preventSelfApprove && (record.submittedBy === actor.userId || record.createdBy === actor.userId)) {
      return res.status(403).json({
        success: false,
        message: 'Segregation of duties violation: You cannot approve or reject your own submission.',
      });
    }

    if (!allowedFrom.includes(record.approvalStatus)) {
      return res.status(400).json({
        success: false,
        message: `Cannot transition from '${record.approvalStatus}' to '${newStatus}'.`,
      });
    }

    const prevStatus = record.approvalStatus;
    const comments = String(req.body?.comments || '').trim();
    const rejectionReason = String(req.body?.rejectionReason || '').trim();

    if (newStatus === 'Rejected' && !rejectionReason) {
      return res.status(400).json({ success: false, message: 'Rejection reason is required.' });
    }

    record.approvalStatus = newStatus;
    record.updatedBy = actor.userId;
    record.updatedByName = actor.userName;

    if (newStatus === 'Submitted' || newStatus === 'Resubmitted') {
      record.submittedBy = actor.userId;
      record.submittedByName = actor.userName;
      record.submittedAt = new Date();
      record.rejectionReason = '';
    } else if (newStatus === 'Under Review') {
      record.reviewedBy = actor.userId;
      record.reviewedByName = actor.userName;
      record.reviewedAt = new Date();
    } else if (newStatus === 'Approved') {
      record.approvedBy = actor.userId;
      record.approvedByName = actor.userName;
      record.approvedAt = new Date();
      record.approvalComments = comments;
      // Lock calculation result
      await CalcModel.updateMany(
        { activityRecordId: String(record._id), status: 'VALID' },
        { $set: { isLocked: true } }
      );
    } else if (newStatus === 'Rejected') {
      record.reviewedBy = actor.userId;
      record.reviewedByName = actor.userName;
      record.reviewedAt = new Date();
      record.rejectionReason = rejectionReason;
      record.approvalComments = comments;
    }

    await record.save();

    await ApprovalModel.create({
      approvalId: `APR-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      activityRecordId: String(record._id),
      recordNumber: record.recordNumber,
      unitId: record.unitId,
      department: record.department,
      action: actionName,
      previousStatus: prevStatus,
      newStatus,
      actorId: actor.userId,
      actorName: actor.userName,
      actorRole: actor.userRole,
      comments,
      rejectionReason,
      actionTimestamp: new Date(),
    });

    await logGhgEvent({
      req,
      action: `WORKFLOW_${actionName}`,
      entityType: 'APPROVAL',
      entityId: String(record._id),
      entityLabel: record.recordNumber,
      unitId: record.unitId,
      department: record.department,
      previousValues: { approvalStatus: prevStatus },
      newValues: { approvalStatus: newStatus, comments, rejectionReason },
      details: `${record.recordNumber}: ${prevStatus} → ${newStatus} by ${actor.userName}`,
    });

    const refreshed = await RecordModel.findById(record._id).select('-supportingDocument.dataUrl').lean();
    res.json({ success: true, record: refreshed });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

exports.submitActivity = (req, res) =>
  transitionWorkflow(req, res, {
    allowedFrom: ['Draft'],
    newStatus: 'Submitted',
    actionName: 'SUBMITTED',
  });

exports.markUnderReview = (req, res) =>
  transitionWorkflow(req, res, {
    allowedFrom: ['Submitted', 'Resubmitted'],
    newStatus: 'Under Review',
    actionName: 'UNDER_REVIEW',
    requireReviewer: true,
    preventSelfApprove: true,
  });

exports.approveActivity = (req, res) =>
  transitionWorkflow(req, res, {
    allowedFrom: ['Submitted', 'Under Review', 'Resubmitted'],
    newStatus: 'Approved',
    actionName: 'APPROVED',
    requireReviewer: true,
    preventSelfApprove: true,
  });

exports.rejectActivity = (req, res) =>
  transitionWorkflow(req, res, {
    allowedFrom: ['Submitted', 'Under Review', 'Resubmitted'],
    newStatus: 'Rejected',
    actionName: 'REJECTED',
    requireReviewer: true,
    preventSelfApprove: true,
  });

exports.resubmitActivity = (req, res) =>
  transitionWorkflow(req, res, {
    allowedFrom: ['Rejected'],
    newStatus: 'Resubmitted',
    actionName: 'RESUBMITTED',
  });

// ==========================================
// 4. EXCEL IMPORT
// ==========================================
exports.downloadTemplate = async (req, res) => {
  try {
    await ensureGhgDefaults(req.companyDb);
    const buffer = await generateTemplateWorkbook(req.companyDb);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="GHG_Activity_Import_Template.xlsx"');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.previewExcelImport = async (req, res) => {
  try {
    await ensureGhgDefaults(req.companyDb);
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ success: false, message: 'Please upload an XLSX or CSV file.' });
    }

    const fileHash = computeFileHash(req.file.buffer);
    const BatchModel = getGhgImportBatchModel(req.companyDb);
    const existingBatch = await BatchModel.findOne({ fileHash, status: { $in: ['IMPORTED', 'PARTIAL'] } }).lean();

    let columnMapping = {};
    if (req.body.columnMapping) {
      try {
        columnMapping = typeof req.body.columnMapping === 'string'
          ? JSON.parse(req.body.columnMapping)
          : req.body.columnMapping;
      } catch (_) {}
    }

    const { headers, rows } = parseExcelBuffer(req.file.buffer);
    const { validRows, invalidRows, duplicateRows } = await validateAndPreviewRows({
      rows,
      columnMapping,
      activeUnitId: req.activeUnitId || 'UNIT-1',
      isAdminOrMultiUnit: isCompanyAdmin(req.user) || req.canSwitchUnits,
      companyDb: req.companyDb,
    });

    const actor = getActorInfo(req);
    const batchId = `BATCH-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    await BatchModel.create({
      batchId,
      fileHash,
      fileName: req.file.originalname || 'upload.xlsx',
      fileSize: req.file.size || req.file.buffer.length,
      unitId: req.activeUnitId || actor.unitId,
      totalRows: rows.length,
      validRows: validRows.length,
      invalidRows: invalidRows.length,
      duplicateRows: duplicateRows.length,
      status: 'PREVIEWED',
      columnMapping,
      errorRows: [...invalidRows, ...duplicateRows],
      uploadedBy: actor.userId,
      uploadedByName: actor.userName,
    });

    res.json({
      success: true,
      batchId,
      fileHash,
      alreadyImportedWarning: existingBatch
        ? `This exact file was previously imported in batch ${existingBatch.batchId} on ${new Date(existingBatch.createdAt).toLocaleString()}. Duplicate rows will be blocked.`
        : null,
      headers,
      totalRows: rows.length,
      validRows,
      invalidRows,
      duplicateRows,
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
};

exports.confirmExcelImport = async (req, res) => {
  try {
    await ensureGhgDefaults(req.companyDb);
    const BatchModel = getGhgImportBatchModel(req.companyDb);
    const RecordModel = getGhgActivityRecordModel(req.companyDb);
    const actor = getActorInfo(req);

    const { batchId, validRows = [], submitAfterImport = false } = req.body;
    if (!batchId) {
      return res.status(400).json({ success: false, message: 'batchId is required.' });
    }

    const batch = await BatchModel.findOne({ batchId });
    if (!batch) {
      return res.status(404).json({ success: false, message: 'Import batch not found.' });
    }
    if (batch.status === 'IMPORTED') {
      return res.status(409).json({ success: false, message: 'This batch has already been imported.' });
    }

    const importedIds = [];
    const failedDuringInsert = [];

    for (const row of validRows) {
      try {
        const dup = await RecordModel.findOne({ duplicateFingerprint: row.duplicateFingerprint, isArchived: false }).lean();
        if (dup) {
          failedDuringInsert.push({ ...row, errors: [`Duplicate of ${dup.recordNumber}`] });
          continue;
        }

        const recordNumber = `GHG-${row.reportingYear}${String(row.reportingMonth).padStart(2, '0')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const initialStatus = submitAfterImport ? 'Submitted' : 'Draft'; // NEVER auto-approve!

        const created = await RecordModel.create({
          recordNumber,
          unitId: row.unitId,
          unitName: getUnitDisplayName(row.unitId),
          department: row.department,
          reportingMonth: row.reportingMonth,
          reportingYear: row.reportingYear,
          financialYear: computeFinancialYear(row.reportingMonth, row.reportingYear),
          recordDate: new Date(row.recordDate),
          scope: row.scope,
          scope2Method: row.scope2Method || 'LOCATION_BASED',
          activityCategory: row.activityCategory,
          activityName: row.activityName,
          quantity: row.quantity,
          measurementUnit: row.measurementUnit,
          supplierOrSource: row.supplierOrSource || '',
          referenceNumber: row.referenceNumber || '',
          productionOutputUnits: row.productionOutputUnits || null,
          remarks: row.remarks || '',
          approvalStatus: initialStatus,
          submittedBy: submitAfterImport ? actor.userId : null,
          submittedByName: submitAfterImport ? actor.userName : '',
          submittedAt: submitAfterImport ? new Date() : null,
          sourceType: 'EXCEL_IMPORT',
          importBatchId: batchId,
          duplicateFingerprint: row.duplicateFingerprint,
          createdBy: actor.userId,
          createdByName: actor.userName,
          createdByRole: actor.userRole,
          updatedBy: actor.userId,
          updatedByName: actor.userName,
        });

        await calculateEmissionForRecord(created, {
          companyDb: req.companyDb,
          user: req.user,
        });

        importedIds.push(created.recordNumber);
      } catch (rowErr) {
        failedDuringInsert.push({ ...row, errors: [rowErr.message] });
      }
    }

    batch.importedCount = importedIds.length;
    batch.failedCount = (batch.errorRows?.length || 0) + failedDuringInsert.length;
    batch.importedRecordIds = importedIds;
    if (failedDuringInsert.length > 0) {
      batch.errorRows = [...(batch.errorRows || []), ...failedDuringInsert];
    }
    batch.status =
      importedIds.length === 0
        ? 'FAILED'
        : batch.failedCount > 0
          ? 'PARTIAL'
          : 'IMPORTED';
    await batch.save();

    await logGhgEvent({
      req,
      action: 'EXCEL_IMPORT_CONFIRMED',
      entityType: 'IMPORT_BATCH',
      entityId: batchId,
      entityLabel: batch.fileName,
      unitId: batch.unitId,
      newValues: {
        importedCount: batch.importedCount,
        failedCount: batch.failedCount,
        status: batch.status,
      },
      details: `Excel import ${batchId} (${batch.fileName}): ${batch.importedCount} imported, ${batch.failedCount} failed/skipped.`,
    });

    res.json({
      success: true,
      batch,
      importedRecordIds: importedIds,
      failedDuringInsert,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getImportBatches = async (req, res) => {
  try {
    const BatchModel = getGhgImportBatchModel(req.companyDb);
    const filter = {};
    if (req.activeUnitId && req.activeUnitId !== 'BOTH') {
      filter.unitId = req.activeUnitId;
    }
    const batches = await BatchModel.find(filter).select('-errorRows').sort({ createdAt: -1 }).limit(50).lean();
    res.json({ success: true, batches });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.downloadImportErrorExcel = async (req, res) => {
  try {
    const BatchModel = getGhgImportBatchModel(req.companyDb);
    const batch = await BatchModel.findOne({ batchId: req.params.batchId }).lean();
    if (!batch) {
      return res.status(404).json({ success: false, message: 'Import batch not found.' });
    }
    const buffer = generateErrorWorkbook(batch.errorRows || []);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="GHG_Import_Errors_${batch.batchId}.xlsx"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
