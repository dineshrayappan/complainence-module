const { getCanonicalUnitId, getCanonicalUnitName } = require('../../models/unitModels');
const { isCompanyAdmin } = require('../../middleware/auth');

function getActorInfo(req) {
  const user = req.user || {};
  return {
    userId: String(user.employeeId || user._id || user.id || 'UNKNOWN'),
    userName: String(user.name || 'Unknown User'),
    userRole: String(user.role || 'SUPERVISOR'),
    department: String(user.department || ''),
    unitId: getCanonicalUnitId(user.unitId || 'UNIT-1'),
  };
}

function isSupervisorRole(user) {
  if (!user) return true;
  if (isCompanyAdmin(user)) return false;
  if (user.role === 'AUDITOR') return false;
  return true;
}

function canReviewOrApprove(user) {
  if (!user) return false;
  if (isCompanyAdmin(user)) return true;
  return user.role === 'AUDITOR';
}

function canManageFactorsAndCategories(user) {
  return isCompanyAdmin(user);
}

/**
 * Compute Indian/Standard Financial Year string e.g. "2025-26" from month (1-12) and year.
 */
function computeFinancialYear(month, year) {
  const m = Number(month);
  const y = Number(year);
  if (!m || !y) return '';
  if (m >= 4) {
    return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
  }
  return `${y - 1}-${String(y % 100).padStart(2, '0')}`;
}

/**
 * Build a unit & department filter scoped to the authenticated user.
 */
function buildScopedFilter(req, extra = {}) {
  const filter = { isArchived: false, ...extra };
  const admin = isCompanyAdmin(req.user);

  if (req.activeUnitId && req.activeUnitId !== 'BOTH') {
    filter.unitId = getCanonicalUnitId(req.activeUnitId);
  } else if (!admin && req.user?.unitId && req.user.unitId !== 'BOTH') {
    filter.unitId = getCanonicalUnitId(req.user.unitId);
  }

  // Department-level isolation for Department Users (SUPERVISOR / ACTION_PERSON)
  if (isSupervisorRole(req.user) && req.user?.department) {
    filter.department = req.user.department;
  }

  return filter;
}

function resolveTargetUnit(req, requestedUnitId) {
  const admin = isCompanyAdmin(req.user);
  if (!admin && req.user?.unitId && req.user.unitId !== 'BOTH') {
    return getCanonicalUnitId(req.user.unitId);
  }
  if (requestedUnitId && requestedUnitId !== 'BOTH') {
    return getCanonicalUnitId(requestedUnitId);
  }
  if (req.activeUnitId && req.activeUnitId !== 'BOTH') {
    return getCanonicalUnitId(req.activeUnitId);
  }
  return 'UNIT-1';
}

function getUnitDisplayName(unitId) {
  return getCanonicalUnitName(unitId);
}

module.exports = {
  getActorInfo,
  isSupervisorRole,
  canReviewOrApprove,
  canManageFactorsAndCategories,
  computeFinancialYear,
  buildScopedFilter,
  resolveTargetUnit,
  getUnitDisplayName,
};
