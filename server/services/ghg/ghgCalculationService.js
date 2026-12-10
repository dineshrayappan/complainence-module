const crypto = require('crypto');
const {
  getGhgEmissionFactorModel,
  getGhgCalculationResultModel,
  getGhgActivityRecordModel,
} = require('../../models/ghg');

/**
 * Unit conversion table: converts `fromUnit` -> `toUnit` by multiplying by factor.
 */
const UNIT_CONVERSIONS = {
  // Energy
  'mwh->kwh': 1000,
  'kwh->mwh': 0.001,
  'gj->kwh': 277.778,
  'kwh->gj': 0.0036,
  'mmbtu->kwh': 293.071,
  'kwh->mmbtu': 0.003412,
  // Volume
  'kl->l': 1000,
  'l->kl': 0.001,
  'm3->l': 1000,
  'l->m3': 0.001,
  'm3->kl': 1,
  'kl->m3': 1,
  'gal->l': 3.78541,
  'l->gal': 0.264172,
  'scm->m3': 1,
  'm3->scm': 1,
  // Mass
  'tonne->kg': 1000,
  'kg->tonne': 0.001,
  't->kg': 1000,
  'kg->t': 0.001,
  'g->kg': 0.001,
  'kg->g': 1000,
  // Distance
  'miles->km': 1.60934,
  'km->miles': 0.621371,
};

function getUnitConversionFactor(fromUnit, toUnit) {
  const from = String(fromUnit || '').trim().toLowerCase();
  const to = String(toUnit || '').trim().toLowerCase();
  if (!from || !to) return null;
  if (from === to) return 1;
  const key = `${from}->${to}`;
  if (UNIT_CONVERSIONS[key] !== undefined) {
    return UNIT_CONVERSIONS[key];
  }
  return null;
}

/**
 * Select the most appropriate approved, active Emission Factor for an activity record.
 */
async function selectBestEmissionFactor(activityRecord, companyDb = null) {
  const FactorModel = getGhgEmissionFactorModel(companyDb);
  const recordDate = activityRecord.recordDate ? new Date(activityRecord.recordDate) : new Date();

  const query = {
    scope: activityRecord.scope,
    category: activityRecord.activityCategory,
    approvalStatus: 'Approved',
    isActive: true,
    effectiveFrom: { $lte: recordDate },
    $or: [{ effectiveTo: null }, { effectiveTo: { $gte: recordDate } }],
  };

  const candidates = await FactorModel.find(query).sort({ version: -1, effectiveFrom: -1 }).lean();

  if (!candidates.length) {
    // Fallback: any active approved factor for scope+category regardless of date window
    const fallback = await FactorModel.find({
      scope: activityRecord.scope,
      category: activityRecord.activityCategory,
      approvalStatus: 'Approved',
      isActive: true,
    })
      .sort({ version: -1 })
      .lean();
    if (!fallback.length) return null;
    candidates.push(...fallback);
  }

  // Prefer Scope 2 method match (MARKET_BASED vs LOCATION_BASED) if applicable
  let methodFiltered = candidates;
  if (activityRecord.scope === 'SCOPE_2' && activityRecord.scope2Method) {
    const methodMatch = candidates.filter((f) => f.calculationMethod === activityRecord.scope2Method);
    if (methodMatch.length) methodFiltered = methodMatch;
  }

  // Prefer exact unit match, then convertible unit match
  const exactUnit = methodFiltered.find(
    (f) => String(f.activityUnit).toLowerCase() === String(activityRecord.measurementUnit).toLowerCase()
  );
  if (exactUnit) return exactUnit;

  const convertible = methodFiltered.find(
    (f) => getUnitConversionFactor(activityRecord.measurementUnit, f.activityUnit) !== null
  );
  return convertible || methodFiltered[0];
}

/**
 * Calculate GHG emissions for a given activity record and persist GhgCalculationResult.
 * - Never silently overwrites locked/approved calculations unless forceRecalculate=true by authorized user.
 * - Marks prior VALID calculations as SUPERSEDED to prevent double counting.
 */
async function calculateEmissionForRecord(
  activityRecord,
  {
    companyDb = null,
    user = null,
    explicitFactorId = null,
    forceRecalculate = false,
    recalculationReason = '',
  } = {}
) {
  const CalcModel = getGhgCalculationResultModel(companyDb);
  const ActivityModel = getGhgActivityRecordModel(companyDb);
  const FactorModel = getGhgEmissionFactorModel(companyDb);

  const actorId = String(user?.employeeId || user?._id || user?.id || 'SYSTEM');
  const actorName = String(user?.name || 'System Calculation Engine');

  // Protect approved/locked records from silent recalculation
  if (activityRecord.approvalStatus === 'Approved' && !forceRecalculate) {
    throw new Error('Cannot recalculate an Approved record without explicit authorized recalculation.');
  }

  let factor = null;
  if (explicitFactorId) {
    factor = await FactorModel.findById(explicitFactorId).lean();
  }
  if (!factor) {
    factor = await selectBestEmissionFactor(activityRecord, companyDb);
  }

  if (!factor) {
    const errMsg = `No approved emission factor found for ${activityRecord.scope} / ${activityRecord.activityCategory}.`;
    await ActivityModel.updateOne(
      { _id: activityRecord._id },
      {
        $set: {
          calculationStatus: 'Error',
          calculationError: errMsg,
        },
      }
    );
    return { success: false, error: errMsg };
  }

  const convFactor = getUnitConversionFactor(activityRecord.measurementUnit, factor.activityUnit);
  if (convFactor === null) {
    const errMsg = `Unit mismatch: Cannot convert '${activityRecord.measurementUnit}' to factor unit '${factor.activityUnit}'.`;
    await ActivityModel.updateOne(
      { _id: activityRecord._id },
      {
        $set: {
          calculationStatus: 'Error',
          calculationError: errMsg,
        },
      }
    );
    return { success: false, error: errMsg };
  }

  const originalQty = Number(activityRecord.quantity || 0);
  const convertedQty = Number((originalQty * convFactor).toFixed(6));

  let co2Kg = 0;
  let ch4Kg = 0;
  let n2oKg = 0;
  let totalKgCo2e = 0;
  let formulaApplied = '';

  if (
    factor.calculationMethod === 'GAS_BREAKDOWN_GWP' &&
    factor.co2Factor !== null &&
    factor.co2Factor !== undefined
  ) {
    const gwpCo2 = Number(factor.gwpCo2 ?? 1);
    const gwpCh4 = Number(factor.gwpCh4 ?? 27.9);
    const gwpN2o = Number(factor.gwpN2o ?? 273);

    co2Kg = convertedQty * Number(factor.co2Factor || 0);
    ch4Kg = convertedQty * Number(factor.ch4Factor || 0);
    n2oKg = convertedQty * Number(factor.n2oFactor || 0);

    totalKgCo2e = co2Kg * gwpCo2 + ch4Kg * gwpCh4 + n2oKg * gwpN2o;
    formulaApplied = `(${convertedQty} ${factor.activityUnit}) × [(${factor.co2Factor}×${gwpCo2}) + (${factor.ch4Factor || 0}×${gwpCh4}) + (${factor.n2oFactor || 0}×${gwpN2o})]`;
  } else {
    totalKgCo2e = convertedQty * Number(factor.factorValue || 0);
    co2Kg = totalKgCo2e;
    formulaApplied = `${convertedQty} ${factor.activityUnit} × ${factor.factorValue} ${factor.factorUnit}`;
  }

  totalKgCo2e = Number(totalKgCo2e.toFixed(4));
  const totalTCo2e = Number((totalKgCo2e / 1000).toFixed(6));

  // Supersede previous VALID calculations for this record to prevent double counting
  await CalcModel.updateMany(
    { activityRecordId: String(activityRecord._id), status: 'VALID' },
    { $set: { status: 'SUPERSEDED' } }
  );

  const calculationId = `CALC-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const calcDoc = await CalcModel.create({
    calculationId,
    activityRecordId: String(activityRecord._id),
    recordNumber: activityRecord.recordNumber,
    unitId: activityRecord.unitId,
    department: activityRecord.department,
    scope: activityRecord.scope,
    scope2Method: activityRecord.scope2Method || 'LOCATION_BASED',
    activityCategory: activityRecord.activityCategory,
    originalQuantity: originalQty,
    originalUnit: activityRecord.measurementUnit,
    convertedQuantity: convertedQty,
    convertedUnit: factor.activityUnit,
    unitConversionFactor: convFactor,
    emissionFactorId: String(factor._id),
    factorCode: factor.factorCode,
    factorName: factor.factorName,
    factorVersion: factor.version,
    factorValue: factor.factorValue,
    factorUnit: factor.factorUnit,
    factorSource: factor.sourceName,
    factorReference: factor.sourceReference,
    calculationMethod: factor.calculationMethod,
    formulaApplied,
    co2Kg: Number(co2Kg.toFixed(4)),
    ch4Kg: Number(ch4Kg.toFixed(6)),
    n2oKg: Number(n2oKg.toFixed(6)),
    gwpApplied: {
      standard: factor.gwpStandard || 'IPCC AR6',
      co2: factor.gwpCo2 ?? 1,
      ch4: factor.gwpCh4 ?? 27.9,
      n2o: factor.gwpN2o ?? 273,
      refrigerant: factor.gwpRefrigerant ?? null,
    },
    totalKgCo2e,
    totalTCo2e,
    status: 'VALID',
    isLocked: activityRecord.approvalStatus === 'Approved',
    calculatedBy: actorId,
    calculatedByName: actorName,
    recalculationReason,
  });

  await ActivityModel.updateOne(
    { _id: activityRecord._id },
    {
      $set: {
        latestCalculationId: calculationId,
        calculatedKgCo2e: totalKgCo2e,
        calculatedTCo2e: totalTCo2e,
        appliedFactorVersion: factor.version,
        appliedFactorName: factor.factorName,
        calculationStatus: 'Calculated',
        calculationError: '',
      },
    }
  );

  return { success: true, calculation: calcDoc };
}

module.exports = {
  getUnitConversionFactor,
  selectBestEmissionFactor,
  calculateEmissionForRecord,
};
