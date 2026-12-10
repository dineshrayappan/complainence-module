const crypto = require('crypto');
const XLSX = require('xlsx');
const {
  getGhgActivityRecordModel,
  getGhgEmissionFactorModel,
  getGhgReductionTargetModel,
  getGhgImportBatchModel,
  getGhgAuditLogModel,
} = require('../../models/ghg');
const { getDepartmentModel, getRootDepartmentModel } = require('../../models/unitModels');
const { ensureGhgDefaults } = require('../../services/ghg/ghgSeedService');
const { logGhgEvent } = require('../../services/ghg/ghgAuditService');
const {
  getActorInfo,
  isSupervisorRole,
  canReviewOrApprove,
  buildScopedFilter,
} = require('./ghgHelpers');

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function applyCommonFilters(filter, query, user) {
  if (query.unitId && query.unitId !== 'ALL' && query.unitId !== 'BOTH') {
    filter.unitId = query.unitId.toUpperCase();
  }
  if (query.department && query.department !== 'ALL' && !isSupervisorRole(user)) {
    filter.department = query.department;
  }
  if (query.financialYear && query.financialYear !== 'ALL') {
    filter.financialYear = query.financialYear;
  }
  if (query.reportingYear && query.reportingYear !== 'ALL') {
    filter.reportingYear = Number(query.reportingYear);
  }
  if (query.reportingMonth && query.reportingMonth !== 'ALL') {
    filter.reportingMonth = Number(query.reportingMonth);
  }
  if (query.scope && query.scope !== 'ALL') {
    filter.scope = query.scope;
  }
  if (query.activityCategory && query.activityCategory !== 'ALL') {
    filter.activityCategory = query.activityCategory;
  }
  if (query.approvalStatus && query.approvalStatus !== 'ALL') {
    filter.approvalStatus = query.approvalStatus;
  }
  return filter;
}

// ==========================================
// 1. GHG DASHBOARD
// ==========================================
exports.getDashboard = async (req, res) => {
  try {
    await ensureGhgDefaults(req.companyDb);
    const RecordModel = getGhgActivityRecordModel(req.companyDb);
    const TargetModel = getGhgReductionTargetModel(req.companyDb);

    const baseFilter = applyCommonFilters(buildScopedFilter(req), req.query, req.user);
    const allRecords = await RecordModel.find(baseFilter).select('-supportingDocument.dataUrl').lean();

    const approvedRecords = allRecords.filter((r) => r.approvalStatus === 'Approved');
    const pendingRecords = allRecords.filter((r) =>
      ['Draft', 'Submitted', 'Under Review', 'Resubmitted'].includes(r.approvalStatus)
    );
    const rejectedRecords = allRecords.filter((r) => r.approvalStatus === 'Rejected');

    const sumTCo2e = (list) => Number(list.reduce((acc, r) => acc + Number(r.calculatedTCo2e || 0), 0).toFixed(4));

    const totalApprovedTCo2e = sumTCo2e(approvedRecords);
    const scope1TCo2e = sumTCo2e(approvedRecords.filter((r) => r.scope === 'SCOPE_1'));
    const scope2TCo2e = sumTCo2e(approvedRecords.filter((r) => r.scope === 'SCOPE_2'));
    const scope3TCo2e = sumTCo2e(approvedRecords.filter((r) => r.scope === 'SCOPE_3'));

    // Monthly trend (Approved vs Pending)
    const monthlyMap = {};
    for (let m = 1; m <= 12; m += 1) {
      monthlyMap[m] = { month: m, label: MONTH_NAMES[m - 1], approvedTCo2e: 0, pendingTCo2e: 0, rejectedTCo2e: 0 };
    }
    allRecords.forEach((r) => {
      const m = Number(r.reportingMonth);
      if (!monthlyMap[m]) return;
      const val = Number(r.calculatedTCo2e || 0);
      if (r.approvalStatus === 'Approved') monthlyMap[m].approvedTCo2e += val;
      else if (r.approvalStatus === 'Rejected') monthlyMap[m].rejectedTCo2e += val;
      else monthlyMap[m].pendingTCo2e += val;
    });
    const monthlyTrend = Object.values(monthlyMap).map((x) => ({
      ...x,
      approvedTCo2e: Number(x.approvedTCo2e.toFixed(4)),
      pendingTCo2e: Number(x.pendingTCo2e.toFixed(4)),
      rejectedTCo2e: Number(x.rejectedTCo2e.toFixed(4)),
    }));

    // Department-wise (Approved)
    const deptMap = {};
    approvedRecords.forEach((r) => {
      const key = r.department || 'Unassigned';
      if (!deptMap[key]) deptMap[key] = { department: key, totalTCo2e: 0, scope1: 0, scope2: 0, scope3: 0, count: 0 };
      const val = Number(r.calculatedTCo2e || 0);
      deptMap[key].totalTCo2e += val;
      if (r.scope === 'SCOPE_1') deptMap[key].scope1 += val;
      if (r.scope === 'SCOPE_2') deptMap[key].scope2 += val;
      if (r.scope === 'SCOPE_3') deptMap[key].scope3 += val;
      deptMap[key].count += 1;
    });
    const departmentBreakdown = Object.values(deptMap)
      .map((d) => ({
        ...d,
        totalTCo2e: Number(d.totalTCo2e.toFixed(4)),
        scope1: Number(d.scope1.toFixed(4)),
        scope2: Number(d.scope2.toFixed(4)),
        scope3: Number(d.scope3.toFixed(4)),
      }))
      .sort((a, b) => b.totalTCo2e - a.totalTCo2e);

    // Unit-wise (Approved)
    const unitMap = {};
    approvedRecords.forEach((r) => {
      const key = r.unitId || 'UNIT-1';
      if (!unitMap[key]) unitMap[key] = { unitId: key, unitName: r.unitName || key, totalTCo2e: 0, count: 0 };
      unitMap[key].totalTCo2e += Number(r.calculatedTCo2e || 0);
      unitMap[key].count += 1;
    });
    const unitBreakdown = Object.values(unitMap).map((u) => ({
      ...u,
      totalTCo2e: Number(u.totalTCo2e.toFixed(4)),
    }));

    // Category / Top Emission Sources (Approved)
    const catMap = {};
    approvedRecords.forEach((r) => {
      const key = `${r.scope}::${r.activityCategory}`;
      if (!catMap[key]) {
        catMap[key] = { scope: r.scope, category: r.activityCategory, totalTCo2e: 0, count: 0 };
      }
      catMap[key].totalTCo2e += Number(r.calculatedTCo2e || 0);
      catMap[key].count += 1;
    });
    const categoryBreakdown = Object.values(catMap)
      .map((c) => ({ ...c, totalTCo2e: Number(c.totalTCo2e.toFixed(4)) }))
      .sort((a, b) => b.totalTCo2e - a.totalTCo2e);

    // Reduction Target Progress
    const targets = await TargetModel.find({ isActive: true }).lean();
    const targetProgress = await computeTargetProgress(targets, req.companyDb, req.activeUnitId);

    // Missing Monthly Submissions (for active departments in the selected/current month & year)
    const checkYear = Number(req.query.reportingYear) || new Date().getFullYear();
    const checkMonth = Number(req.query.reportingMonth) || new Date().getMonth() + 1;
    const DeptModel = getDepartmentModel(req.activeUnitId === 'UNIT-2' ? 'UNIT-2' : 'UNIT-1', req.companyDb);
    const RootDeptModel = getRootDepartmentModel(req.companyDb);
    let departments = await DeptModel.find({ isActive: { $ne: false } }).lean();
    if (!departments.length) {
      departments = await RootDeptModel.find({ isActive: { $ne: false } }).lean();
    }
    const submittedDepts = new Set(
      allRecords
        .filter(
          (r) =>
            Number(r.reportingYear) === checkYear &&
            Number(r.reportingMonth) === checkMonth &&
            r.approvalStatus !== 'Draft'
        )
        .map((r) => String(r.department).toLowerCase())
    );
    const missingMonthlySubmissions = departments
      .filter((d) => d.name && !submittedDepts.has(String(d.name).toLowerCase()))
      .map((d) => ({
        department: d.name,
        reportingMonth: checkMonth,
        reportingYear: checkYear,
        unitId: req.activeUnitId || 'UNIT-1',
      }));

    res.json({
      success: true,
      hasData: allRecords.length > 0,
      summary: {
        totalRecords: allRecords.length,
        approvedCount: approvedRecords.length,
        pendingCount: pendingRecords.length,
        rejectedCount: rejectedRecords.length,
        totalApprovedTCo2e,
        scope1TCo2e,
        scope2TCo2e,
        scope3TCo2e,
        pendingTCo2e: sumTCo2e(pendingRecords),
        rejectedTCo2e: sumTCo2e(rejectedRecords),
      },
      scopeDistribution: [
        { scope: 'SCOPE_1', label: 'Scope 1 (Direct)', totalTCo2e: scope1TCo2e },
        { scope: 'SCOPE_2', label: 'Scope 2 (Indirect Energy)', totalTCo2e: scope2TCo2e },
        { scope: 'SCOPE_3', label: 'Scope 3 (Value Chain)', totalTCo2e: scope3TCo2e },
      ],
      monthlyTrend,
      departmentBreakdown,
      unitBreakdown,
      categoryBreakdown,
      topSources: categoryBreakdown.slice(0, 5),
      targetProgress,
      missingMonthlySubmissions,
      pendingRecords: pendingRecords.slice(0, 20),
      rejectedRecords: rejectedRecords.slice(0, 20),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 2. REDUCTION TARGETS
// ==========================================
async function computeTargetProgress(targets, companyDb, activeUnitId) {
  const RecordModel = getGhgActivityRecordModel(companyDb);
  const results = [];

  for (const t of targets) {
    const match = {
      isArchived: false,
      approvalStatus: 'Approved',
      reportingYear: t.targetYear,
    };
    if (t.targetLevel === 'UNIT' && t.unitId && t.unitId !== 'ALL') {
      match.unitId = t.unitId;
    } else if (activeUnitId && activeUnitId !== 'BOTH') {
      match.unitId = activeUnitId;
    }
    if (t.targetLevel === 'DEPARTMENT' && t.department && t.department !== 'ALL') {
      match.department = t.department;
    }
    if (t.scope && t.scope !== 'ALL') {
      match.scope = t.scope;
    }

    const recs = await RecordModel.find(match).lean();
    let actualEmissions = 0;
    if (t.metricType === 'INTENSITY') {
      const totalKg = recs.reduce((s, r) => s + Number(r.calculatedKgCo2e || 0), 0);
      const totalProd = recs.reduce((s, r) => s + Number(r.productionOutputUnits || 0), 0);
      actualEmissions = totalProd > 0 ? Number((totalKg / totalProd).toFixed(4)) : 0;
    } else {
      actualEmissions = Number(recs.reduce((s, r) => s + Number(r.calculatedTCo2e || 0), 0).toFixed(4));
    }

    const requiredReduction = Math.max(0, Number(t.baselineEmissions) - Number(t.targetEmissions));
    const achievedReduction = Number(t.baselineEmissions) - actualEmissions;
    const achievementPercentage =
      recs.length === 0
        ? 0
        : requiredReduction > 0
          ? Number(Math.max(0, Math.min(100, (achievedReduction / requiredReduction) * 100)).toFixed(2))
          : actualEmissions <= t.targetEmissions
            ? 100
            : 0;

    results.push({
      ...t,
      actualEmissions,
      achievementPercentage,
      approvedRecordCount: recs.length,
    });
  }
  return results;
}

exports.getTargets = async (req, res) => {
  try {
    const TargetModel = getGhgReductionTargetModel(req.companyDb);
    const filter = { isActive: true };
    if (req.activeUnitId && req.activeUnitId !== 'BOTH') {
      filter.$or = [{ unitId: 'ALL' }, { unitId: req.activeUnitId }];
    }
    const targets = await TargetModel.find(filter).sort({ createdAt: -1 }).lean();
    const enriched = await computeTargetProgress(targets, req.companyDb, req.activeUnitId);
    res.json({ success: true, targets: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createTarget = async (req, res) => {
  try {
    if (!canReviewOrApprove(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Environmental Officers or Admins can create reduction targets.' });
    }
    const TargetModel = getGhgReductionTargetModel(req.companyDb);
    const actor = getActorInfo(req);

    const {
      targetName,
      targetLevel,
      unitId,
      department,
      scope,
      metricType,
      intensityDenominatorUnit,
      baselineYear,
      baselineEmissions,
      targetYear,
      targetReductionPercentage,
      reportingBoundary,
      remarks,
    } = req.body;

    if (!targetName || !targetLevel || !baselineYear || baselineEmissions === undefined || !targetYear || targetReductionPercentage === undefined) {
      return res.status(400).json({ success: false, message: 'Missing required reduction target fields.' });
    }

    const baseVal = Number(baselineEmissions);
    const pct = Number(targetReductionPercentage);
    const targetEmissions = Number((baseVal * (1 - pct / 100)).toFixed(4));
    const targetCode = `TGT-${targetYear}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const target = await TargetModel.create({
      targetCode,
      targetName: String(targetName).trim(),
      targetLevel,
      unitId: unitId || 'ALL',
      department: department || 'ALL',
      scope: scope || 'ALL',
      metricType: metricType || 'ABSOLUTE',
      intensityDenominatorUnit: intensityDenominatorUnit || 'garment produced',
      baselineYear: Number(baselineYear),
      baselineEmissions: baseVal,
      targetYear: Number(targetYear),
      targetReductionPercentage: pct,
      targetEmissions,
      reportingBoundary: reportingBoundary || 'Operational Control (GHG Protocol Corporate Standard)',
      remarks: String(remarks || '').trim(),
      createdBy: actor.userId,
      createdByName: actor.userName,
      updatedBy: actor.userId,
    });

    await logGhgEvent({
      req,
      action: 'REDUCTION_TARGET_CREATED',
      entityType: 'REDUCTION_TARGET',
      entityId: String(target._id),
      entityLabel: target.targetCode,
      newValues: target.toObject(),
      details: `Created reduction target '${target.targetName}' (-${pct}% by ${targetYear})`,
    });

    res.status(201).json({ success: true, target });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deleteTarget = async (req, res) => {
  try {
    if (!canReviewOrApprove(req.user)) {
      return res.status(403).json({ success: false, message: 'Unauthorized to archive reduction targets.' });
    }
    const TargetModel = getGhgReductionTargetModel(req.companyDb);
    const actor = getActorInfo(req);
    const target = await TargetModel.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Target not found.' });
    }
    target.isActive = false;
    target.updatedBy = actor.userId;
    await target.save();

    await logGhgEvent({
      req,
      action: 'REDUCTION_TARGET_ARCHIVED',
      entityType: 'REDUCTION_TARGET',
      entityId: String(target._id),
      entityLabel: target.targetCode,
      details: `Archived reduction target '${target.targetName}'`,
    });

    res.json({ success: true, message: 'Target archived.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 3. ENVIRONMENTAL REPORTS (14 REPORTS)
// ==========================================
async function buildReportPayload(reportType, req) {
  await ensureGhgDefaults(req.companyDb);
  const RecordModel = getGhgActivityRecordModel(req.companyDb);
  const FactorModel = getGhgEmissionFactorModel(req.companyDb);
  const TargetModel = getGhgReductionTargetModel(req.companyDb);
  const BatchModel = getGhgImportBatchModel(req.companyDb);
  const AuditModel = getGhgAuditLogModel(req.companyDb);

  const filter = applyCommonFilters(buildScopedFilter(req), req.query, req.user);
  if (req.query.startDate || req.query.endDate) {
    filter.recordDate = {};
    if (req.query.startDate) filter.recordDate.$gte = new Date(req.query.startDate);
    if (req.query.endDate) filter.recordDate.$lte = new Date(req.query.endDate);
  }

  let reportTitle = 'Overall GHG Emission Report';
  let columns = [];
  let rows = [];
  let factorRefs = new Set();

  const fetchRecords = async (extra = {}) => {
    const recs = await RecordModel.find({ ...filter, ...extra }).select('-supportingDocument.dataUrl').sort({ recordDate: -1 }).lean();
    recs.forEach((r) => {
      if (r.appliedFactorName) factorRefs.add(`${r.appliedFactorName} (v${r.appliedFactorVersion || 1})`);
    });
    return recs;
  };

  switch (reportType) {
    case 'scope-1':
    case 'scope-2':
    case 'scope-3': {
      const scopeMap = { 'scope-1': 'SCOPE_1', 'scope-2': 'SCOPE_2', 'scope-3': 'SCOPE_3' };
      reportTitle = `${scopeMap[reportType].replace('_', ' ')} Emission Report`;
      const recs = await fetchRecords({ scope: scopeMap[reportType] });
      columns = ['Record No', 'Unit', 'Department', 'Month/Year', 'Category', 'Activity', 'Quantity', 'Unit', 'Factor', 'tCO2e', 'Status'];
      rows = recs.map((r) => ({
        recordNumber: r.recordNumber,
        unitId: r.unitId,
        department: r.department,
        period: `${r.reportingMonth}/${r.reportingYear}`,
        category: r.activityCategory,
        activityName: r.activityName,
        quantity: r.quantity,
        measurementUnit: r.measurementUnit,
        factor: r.appliedFactorName ? `${r.appliedFactorName} (v${r.appliedFactorVersion})` : 'N/A',
        tCo2e: r.calculatedTCo2e,
        status: r.approvalStatus,
      }));
      break;
    }
    case 'monthly-emission': {
      reportTitle = 'Monthly GHG Emission Report';
      const recs = await fetchRecords();
      const map = {};
      recs.forEach((r) => {
        const key = `${r.reportingYear}-${String(r.reportingMonth).padStart(2, '0')}`;
        if (!map[key]) map[key] = { period: key, records: 0, scope1: 0, scope2: 0, scope3: 0, totalTCo2e: 0 };
        map[key].records += 1;
        const v = Number(r.calculatedTCo2e || 0);
        if (r.scope === 'SCOPE_1') map[key].scope1 += v;
        if (r.scope === 'SCOPE_2') map[key].scope2 += v;
        if (r.scope === 'SCOPE_3') map[key].scope3 += v;
        map[key].totalTCo2e += v;
      });
      columns = ['Period', 'Records', 'Scope 1 (tCO2e)', 'Scope 2 (tCO2e)', 'Scope 3 (tCO2e)', 'Total (tCO2e)'];
      rows = Object.values(map).map((x) => ({
        ...x,
        scope1: Number(x.scope1.toFixed(4)),
        scope2: Number(x.scope2.toFixed(4)),
        scope3: Number(x.scope3.toFixed(4)),
        totalTCo2e: Number(x.totalTCo2e.toFixed(4)),
      }));
      break;
    }
    case 'department-wise': {
      reportTitle = 'Department-wise GHG Emission Report';
      const recs = await fetchRecords();
      const map = {};
      recs.forEach((r) => {
        const k = `${r.unitId}::${r.department}`;
        if (!map[k]) map[k] = { unitId: r.unitId, department: r.department, records: 0, totalTCo2e: 0 };
        map[k].records += 1;
        map[k].totalTCo2e += Number(r.calculatedTCo2e || 0);
      });
      columns = ['Unit', 'Department', 'Records', 'Total Emissions (tCO2e)'];
      rows = Object.values(map).map((x) => ({ ...x, totalTCo2e: Number(x.totalTCo2e.toFixed(4)) }));
      break;
    }
    case 'unit-wise': {
      reportTitle = 'Unit-wise GHG Emission Report';
      const recs = await fetchRecords();
      const map = {};
      recs.forEach((r) => {
        if (!map[r.unitId]) map[r.unitId] = { unitId: r.unitId, unitName: r.unitName || r.unitId, records: 0, totalTCo2e: 0 };
        map[r.unitId].records += 1;
        map[r.unitId].totalTCo2e += Number(r.calculatedTCo2e || 0);
      });
      columns = ['Unit ID', 'Unit Name', 'Records', 'Total Emissions (tCO2e)'];
      rows = Object.values(map).map((x) => ({ ...x, totalTCo2e: Number(x.totalTCo2e.toFixed(4)) }));
      break;
    }
    case 'activity-consumption': {
      reportTitle = 'Activity-wise Consumption Report';
      const recs = await fetchRecords();
      const map = {};
      recs.forEach((r) => {
        const k = `${r.scope}::${r.activityCategory}::${r.measurementUnit}`;
        if (!map[k]) map[k] = { scope: r.scope, category: r.activityCategory, unit: r.measurementUnit, totalQuantity: 0, totalTCo2e: 0 };
        map[k].totalQuantity += Number(r.quantity || 0);
        map[k].totalTCo2e += Number(r.calculatedTCo2e || 0);
      });
      columns = ['Scope', 'Category', 'Measurement Unit', 'Total Quantity', 'Total (tCO2e)'];
      rows = Object.values(map).map((x) => ({ ...x, totalTCo2e: Number(x.totalTCo2e.toFixed(4)) }));
      break;
    }
    case 'emission-factor-register': {
      reportTitle = 'Emission Factor Register';
      const factors = await FactorModel.find({}).sort({ scope: 1, category: 1, version: -1 }).lean();
      factors.forEach((f) => factorRefs.add(`${f.sourceName} (${f.publicationYear})`));
      columns = ['Code', 'Factor Name', 'Scope', 'Category', 'Value', 'Unit', 'Version', 'Source', 'Status'];
      rows = factors.map((f) => ({
        factorCode: f.factorCode,
        factorName: f.factorName,
        scope: f.scope,
        category: f.category,
        factorValue: f.factorValue,
        factorUnit: f.factorUnit,
        version: `v${f.version}`,
        source: f.sourceName,
        status: f.approvalStatus,
      }));
      break;
    }
    case 'reduction-progress': {
      reportTitle = 'GHG Reduction Progress Report';
      const targets = await TargetModel.find({ isActive: true }).lean();
      const progress = await computeTargetProgress(targets, req.companyDb, req.activeUnitId);
      columns = ['Code', 'Target Name', 'Level', 'Baseline Year', 'Baseline', 'Target Year', 'Target', 'Actual', 'Achievement %'];
      rows = progress.map((t) => ({
        targetCode: t.targetCode,
        targetName: t.targetName,
        targetLevel: t.targetLevel,
        baselineYear: t.baselineYear,
        baselineEmissions: t.baselineEmissions,
        targetYear: t.targetYear,
        targetEmissions: t.targetEmissions,
        actualEmissions: t.actualEmissions,
        achievementPercentage: `${t.achievementPercentage}%`,
      }));
      break;
    }
    case 'pending-verification': {
      reportTitle = 'Pending Verification Report';
      const recs = await fetchRecords({ approvalStatus: { $in: ['Draft', 'Submitted', 'Under Review', 'Resubmitted', 'Rejected'] } });
      columns = ['Record No', 'Unit', 'Department', 'Scope', 'Category', 'Quantity', 'tCO2e', 'Status', 'Submitted By'];
      rows = recs.map((r) => ({
        recordNumber: r.recordNumber,
        unitId: r.unitId,
        department: r.department,
        scope: r.scope,
        category: r.activityCategory,
        quantity: `${r.quantity} ${r.measurementUnit}`,
        tCo2e: r.calculatedTCo2e,
        status: r.approvalStatus,
        submittedBy: r.submittedByName || r.createdByName,
      }));
      break;
    }
    case 'excel-import-errors': {
      reportTitle = 'Excel Import Error Report';
      const batches = await BatchModel.find({}).sort({ createdAt: -1 }).limit(50).lean();
      columns = ['Batch ID', 'File Name', 'Unit', 'Total Rows', 'Valid', 'Invalid', 'Duplicates', 'Imported', 'Status', 'Uploaded By'];
      rows = batches.map((b) => ({
        batchId: b.batchId,
        fileName: b.fileName,
        unitId: b.unitId,
        totalRows: b.totalRows,
        validRows: b.validRows,
        invalidRows: b.invalidRows,
        duplicateRows: b.duplicateRows,
        importedCount: b.importedCount,
        status: b.status,
        uploadedBy: b.uploadedByName,
      }));
      break;
    }
    case 'ghg-audit-history': {
      reportTitle = 'GHG Audit History Report';
      const logs = await AuditModel.find({}).sort({ createdAt: -1 }).limit(200).lean();
      columns = ['Timestamp', 'User', 'Role', 'Unit', 'Action', 'Entity Type', 'Entity', 'Details'];
      rows = logs.map((l) => ({
        createdAt: l.createdAt,
        userName: l.userName,
        userRole: l.userRole,
        unitId: l.unitId,
        action: l.action,
        entityType: l.entityType,
        entityLabel: l.entityLabel,
        details: l.details,
      }));
      break;
    }
    case 'carbon-footprint':
    case 'overall-emission':
    default: {
      reportTitle = reportType === 'carbon-footprint' ? 'Corporate Carbon Footprint Report' : 'Overall GHG Emission Report';
      const recs = await fetchRecords();
      columns = ['Record No', 'Unit', 'Department', 'Period', 'Scope', 'Category', 'Activity', 'Quantity', 'Unit', 'tCO2e', 'Status'];
      rows = recs.map((r) => ({
        recordNumber: r.recordNumber,
        unitId: r.unitId,
        department: r.department,
        period: `${r.reportingMonth}/${r.reportingYear}`,
        scope: r.scope,
        category: r.activityCategory,
        activityName: r.activityName,
        quantity: r.quantity,
        measurementUnit: r.measurementUnit,
        tCo2e: r.calculatedTCo2e,
        status: r.approvalStatus,
      }));
      break;
    }
  }

  return {
    metadata: {
      reportType,
      reportTitle,
      reportingBoundary: `Operational Control (${req.activeUnitId || 'UNIT-1'})`,
      calculationMethodology: 'GHG Protocol Corporate Standard (Activity Quantity × Versioned Emission Factor × GWP AR6)',
      factorReferences: Array.from(factorRefs),
      approvalStatusFilter: req.query.approvalStatus || 'ALL',
      generatedAt: new Date().toISOString(),
    },
    columns,
    rows,
  };
}

exports.getReport = async (req, res) => {
  try {
    const payload = await buildReportPayload(req.params.reportType, req);
    res.json({ success: true, ...payload });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.exportReportExcel = async (req, res) => {
  try {
    const payload = await buildReportPayload(req.params.reportType, req);
    const wb = XLSX.utils.book_new();

    const metaRows = [
      ['Report Title', payload.metadata.reportTitle],
      ['Reporting Boundary', payload.metadata.reportingBoundary],
      ['Calculation Methodology', payload.metadata.calculationMethodology],
      ['Factor References', payload.metadata.factorReferences.join('; ') || 'N/A'],
      ['Approval Status Filter', payload.metadata.approvalStatusFilter],
      ['Generated At', payload.metadata.generatedAt],
    ];
    const wsMeta = XLSX.utils.aoa_to_sheet(metaRows);
    XLSX.utils.book_append_sheet(wb, wsMeta, 'Report_Metadata');

    const wsData = XLSX.utils.json_to_sheet(payload.rows.length ? payload.rows : [{ Message: 'No records found for selected filters.' }]);
    XLSX.utils.book_append_sheet(wb, wsData, 'Report_Data');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="GHG_${req.params.reportType}_${Date.now()}.xlsx"`);
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 4. AUDIT HISTORY
// ==========================================
exports.getAuditLogs = async (req, res) => {
  try {
    const AuditModel = getGhgAuditLogModel(req.companyDb);
    const filter = {};
    if (req.activeUnitId && req.activeUnitId !== 'BOTH') {
      filter.unitId = req.activeUnitId;
    }
    if (req.query.entityType && req.query.entityType !== 'ALL') {
      filter.entityType = req.query.entityType;
    }
    if (req.query.action && req.query.action !== 'ALL') {
      filter.action = req.query.action;
    }
    const logs = await AuditModel.find(filter).sort({ createdAt: -1 }).limit(250).lean();
    res.json({ success: true, logs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
