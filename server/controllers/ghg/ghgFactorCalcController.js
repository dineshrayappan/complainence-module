const {
  getGhgEmissionFactorModel,
  getGhgCalculationResultModel,
  getGhgActivityRecordModel,
} = require('../../models/ghg');
const { ensureGhgDefaults } = require('../../services/ghg/ghgSeedService');
const { calculateEmissionForRecord } = require('../../services/ghg/ghgCalculationService');
const { logGhgEvent } = require('../../services/ghg/ghgAuditService');
const {
  getActorInfo,
  canReviewOrApprove,
  canManageFactorsAndCategories,
  buildScopedFilter,
} = require('./ghgHelpers');
const { enforceUnitMatch } = require('../../middleware/auth');

// ==========================================
// 1. EMISSION FACTOR MASTER
// ==========================================
exports.getFactors = async (req, res) => {
  try {
    await ensureGhgDefaults(req.companyDb);
    const FactorModel = getGhgEmissionFactorModel(req.companyDb);
    const filter = {};
    if (req.query.scope) filter.scope = req.query.scope;
    if (req.query.category) filter.category = req.query.category;
    if (req.query.approvalStatus) filter.approvalStatus = req.query.approvalStatus;
    if (req.query.activeOnly === 'true') filter.isActive = true;
    if (req.query.search) {
      const rx = new RegExp(req.query.search, 'i');
      filter.$or = [
        { factorCode: rx },
        { factorName: rx },
        { category: rx },
        { sourceName: rx },
        { geographicApplicability: rx },
      ];
    }

    const factors = await FactorModel.find(filter)
      .sort({ scope: 1, category: 1, version: -1 })
      .lean();
    res.json({ success: true, factors });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createFactor = async (req, res) => {
  try {
    if (!canManageFactorsAndCategories(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Admins can create emission factors.' });
    }
    const FactorModel = getGhgEmissionFactorModel(req.companyDb);
    const actor = getActorInfo(req);

    const {
      factorCode,
      factorName,
      scope,
      category,
      activityUnit,
      factorValue,
      factorUnit,
      calculationMethod,
      co2Factor,
      ch4Factor,
      n2oFactor,
      refrigerantType,
      gwpStandard,
      gwpCo2,
      gwpCh4,
      gwpN2o,
      gwpRefrigerant,
      gasCoverage,
      geographicApplicability,
      sourceName,
      sourceReference,
      publicationYear,
      effectiveFrom,
      effectiveTo,
    } = req.body;

    if (!factorName || !scope || !category || !activityUnit || factorValue === undefined || !sourceName || !publicationYear || !effectiveFrom) {
      return res.status(400).json({ success: false, message: 'Missing required emission factor fields.' });
    }

    const code = factorCode
      ? String(factorCode).trim().toUpperCase()
      : `EF-${scope.replace('SCOPE_', 'S')}-${Date.now().toString().slice(-5)}`;

    const factor = await FactorModel.create({
      factorCode: code,
      factorName: String(factorName).trim(),
      scope,
      category: String(category).trim(),
      activityUnit: String(activityUnit).trim(),
      factorValue: Number(factorValue),
      factorUnit: String(factorUnit || `kg CO2e/${activityUnit}`).trim(),
      calculationMethod: calculationMethod || 'SIMPLE_MULTIPLIER',
      co2Factor: co2Factor !== undefined && co2Factor !== '' ? Number(co2Factor) : null,
      ch4Factor: ch4Factor !== undefined && ch4Factor !== '' ? Number(ch4Factor) : null,
      n2oFactor: n2oFactor !== undefined && n2oFactor !== '' ? Number(n2oFactor) : null,
      refrigerantType: String(refrigerantType || '').trim(),
      gwpStandard: String(gwpStandard || 'IPCC AR6').trim(),
      gwpCo2: gwpCo2 !== undefined ? Number(gwpCo2) : 1,
      gwpCh4: gwpCh4 !== undefined ? Number(gwpCh4) : 27.9,
      gwpN2o: gwpN2o !== undefined ? Number(gwpN2o) : 273,
      gwpRefrigerant: gwpRefrigerant !== undefined && gwpRefrigerant !== '' ? Number(gwpRefrigerant) : null,
      gasCoverage: String(gasCoverage || 'CO2, CH4, N2O (CO2e)').trim(),
      geographicApplicability: String(geographicApplicability || 'India').trim(),
      sourceName: String(sourceName).trim(),
      sourceReference: String(sourceReference || '').trim(),
      publicationYear: Number(publicationYear),
      effectiveFrom: new Date(effectiveFrom),
      effectiveTo: effectiveTo ? new Date(effectiveTo) : null,
      version: 1,
      approvalStatus: 'Pending Review',
      isActive: true,
      createdBy: actor.userId,
      createdByName: actor.userName,
      updatedBy: actor.userId,
    });

    await logGhgEvent({
      req,
      action: 'EMISSION_FACTOR_CREATED',
      entityType: 'EMISSION_FACTOR',
      entityId: String(factor._id),
      entityLabel: `${factor.factorCode} v${factor.version}`,
      newValues: factor.toObject(),
      details: `Created emission factor '${factor.factorName}' (v1, Pending Review)`,
    });

    res.status(201).json({ success: true, factor });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createFactorVersion = async (req, res) => {
  try {
    if (!canManageFactorsAndCategories(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Admins can version emission factors.' });
    }
    const FactorModel = getGhgEmissionFactorModel(req.companyDb);
    const actor = getActorInfo(req);

    const baseFactor = await FactorModel.findById(req.params.id).lean();
    if (!baseFactor) {
      return res.status(404).json({ success: false, message: 'Base emission factor not found.' });
    }

    const latest = await FactorModel.findOne({ factorCode: baseFactor.factorCode })
      .sort({ version: -1 })
      .lean();
    const nextVersion = (latest?.version || baseFactor.version || 1) + 1;

    const newFactor = await FactorModel.create({
      factorCode: baseFactor.factorCode,
      factorName: req.body.factorName || baseFactor.factorName,
      scope: baseFactor.scope,
      category: baseFactor.category,
      activityUnit: req.body.activityUnit || baseFactor.activityUnit,
      factorValue: req.body.factorValue !== undefined ? Number(req.body.factorValue) : baseFactor.factorValue,
      factorUnit: req.body.factorUnit || baseFactor.factorUnit,
      calculationMethod: req.body.calculationMethod || baseFactor.calculationMethod,
      co2Factor: req.body.co2Factor !== undefined ? Number(req.body.co2Factor) : baseFactor.co2Factor,
      ch4Factor: req.body.ch4Factor !== undefined ? Number(req.body.ch4Factor) : baseFactor.ch4Factor,
      n2oFactor: req.body.n2oFactor !== undefined ? Number(req.body.n2oFactor) : baseFactor.n2oFactor,
      refrigerantType: req.body.refrigerantType ?? baseFactor.refrigerantType,
      gwpStandard: req.body.gwpStandard || baseFactor.gwpStandard,
      gwpCo2: req.body.gwpCo2 !== undefined ? Number(req.body.gwpCo2) : baseFactor.gwpCo2,
      gwpCh4: req.body.gwpCh4 !== undefined ? Number(req.body.gwpCh4) : baseFactor.gwpCh4,
      gwpN2o: req.body.gwpN2o !== undefined ? Number(req.body.gwpN2o) : baseFactor.gwpN2o,
      gwpRefrigerant: req.body.gwpRefrigerant !== undefined ? Number(req.body.gwpRefrigerant) : baseFactor.gwpRefrigerant,
      gasCoverage: req.body.gasCoverage || baseFactor.gasCoverage,
      geographicApplicability: req.body.geographicApplicability || baseFactor.geographicApplicability,
      sourceName: req.body.sourceName || baseFactor.sourceName,
      sourceReference: req.body.sourceReference || baseFactor.sourceReference,
      publicationYear: req.body.publicationYear ? Number(req.body.publicationYear) : baseFactor.publicationYear,
      effectiveFrom: req.body.effectiveFrom ? new Date(req.body.effectiveFrom) : new Date(),
      effectiveTo: req.body.effectiveTo ? new Date(req.body.effectiveTo) : null,
      version: nextVersion,
      previousVersionId: String(baseFactor._id),
      approvalStatus: 'Pending Review',
      isActive: true,
      createdBy: actor.userId,
      createdByName: actor.userName,
      updatedBy: actor.userId,
    });

    await logGhgEvent({
      req,
      action: 'EMISSION_FACTOR_VERSIONED',
      entityType: 'EMISSION_FACTOR',
      entityId: String(newFactor._id),
      entityLabel: `${newFactor.factorCode} v${newFactor.version}`,
      previousValues: { version: baseFactor.version, factorValue: baseFactor.factorValue },
      newValues: { version: newFactor.version, factorValue: newFactor.factorValue },
      details: `Created v${nextVersion} of ${newFactor.factorCode} (historical v${baseFactor.version} preserved)`,
    });

    res.status(201).json({ success: true, factor: newFactor });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.approveFactor = async (req, res) => {
  try {
    if (!canManageFactorsAndCategories(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Admins can approve emission factors.' });
    }
    const FactorModel = getGhgEmissionFactorModel(req.companyDb);
    const actor = getActorInfo(req);
    const factor = await FactorModel.findById(req.params.id);
    if (!factor) {
      return res.status(404).json({ success: false, message: 'Emission factor not found.' });
    }

    const prevStatus = factor.approvalStatus;
    factor.approvalStatus = 'Approved';
    factor.isActive = true;
    factor.approvedBy = actor.userId;
    factor.approvedByName = actor.userName;
    factor.approvedAt = new Date();
    factor.reviewNotes = String(req.body?.reviewNotes || '').trim();
    factor.updatedBy = actor.userId;
    await factor.save();

    await logGhgEvent({
      req,
      action: 'EMISSION_FACTOR_APPROVED',
      entityType: 'EMISSION_FACTOR',
      entityId: String(factor._id),
      entityLabel: `${factor.factorCode} v${factor.version}`,
      previousValues: { approvalStatus: prevStatus },
      newValues: { approvalStatus: 'Approved', approvedBy: actor.userId },
      details: `Approved emission factor ${factor.factorCode} v${factor.version}`,
    });

    res.json({ success: true, factor });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.deactivateFactor = async (req, res) => {
  try {
    if (!canManageFactorsAndCategories(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Admins can deactivate emission factors.' });
    }
    const FactorModel = getGhgEmissionFactorModel(req.companyDb);
    const actor = getActorInfo(req);
    const factor = await FactorModel.findById(req.params.id);
    if (!factor) {
      return res.status(404).json({ success: false, message: 'Emission factor not found.' });
    }

    factor.isActive = false;
    factor.approvalStatus = 'Deactivated';
    factor.effectiveTo = factor.effectiveTo || new Date();
    factor.updatedBy = actor.userId;
    await factor.save();

    await logGhgEvent({
      req,
      action: 'EMISSION_FACTOR_DEACTIVATED',
      entityType: 'EMISSION_FACTOR',
      entityId: String(factor._id),
      entityLabel: `${factor.factorCode} v${factor.version}`,
      details: `Deactivated emission factor ${factor.factorCode} v${factor.version} (historical calculations preserved)`,
    });

    res.json({ success: true, factor });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// ==========================================
// 2. EMISSION CALCULATIONS
// ==========================================
exports.getCalculations = async (req, res) => {
  try {
    const CalcModel = getGhgCalculationResultModel(req.companyDb);
    const filter = {};

    const scoped = buildScopedFilter(req);
    if (scoped.unitId) filter.unitId = scoped.unitId;
    if (scoped.department) filter.department = scoped.department;
    if (req.query.scope) filter.scope = req.query.scope;
    if (req.query.status) filter.status = req.query.status;
    else filter.status = 'VALID';

    const calculations = await CalcModel.find(filter).sort({ createdAt: -1 }).limit(200).lean();
    res.json({ success: true, calculations });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.recalculateActivity = async (req, res) => {
  try {
    if (!canReviewOrApprove(req.user)) {
      return res.status(403).json({ success: false, message: 'Only Environmental Officers or Admins can trigger recalculation.' });
    }
    const RecordModel = getGhgActivityRecordModel(req.companyDb);
    const record = await RecordModel.findById(req.params.activityId);
    if (!record || record.isArchived) {
      return res.status(404).json({ success: false, message: 'Activity record not found.' });
    }
    if (!enforceUnitMatch(record.unitId, req, res)) return;

    const reason = String(req.body?.reason || '').trim();
    if (record.approvalStatus === 'Approved' && !reason) {
      return res.status(400).json({ success: false, message: 'Recalculation reason is required for Approved records.' });
    }

    const result = await calculateEmissionForRecord(record, {
      companyDb: req.companyDb,
      user: req.user,
      explicitFactorId: req.body?.factorId || null,
      forceRecalculate: true,
      recalculationReason: reason || 'Authorized manual recalculation',
    });

    if (!result.success) {
      return res.status(400).json({ success: false, message: result.error });
    }

    await logGhgEvent({
      req,
      action: 'CALCULATION_RECALCULATED',
      entityType: 'CALCULATION',
      entityId: String(result.calculation.calculationId),
      entityLabel: record.recordNumber,
      unitId: record.unitId,
      department: record.department,
      newValues: {
        totalTCo2e: result.calculation.totalTCo2e,
        factorCode: result.calculation.factorCode,
        factorVersion: result.calculation.factorVersion,
        reason,
      },
      details: `Recalculated ${record.recordNumber}: ${result.calculation.totalTCo2e} tCO2e (${reason || 'Manual'})`,
    });

    res.json({ success: true, calculation: result.calculation });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
