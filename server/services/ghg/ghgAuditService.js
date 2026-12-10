const crypto = require('crypto');
const { getGhgAuditLogModel } = require('../../models/ghg');

/**
 * Record an immutable GHG audit log entry in ghg_audit_logs.
 * Non-blocking on secondary failures but logs warnings cleanly.
 */
async function logGhgEvent({
  req = null,
  action,
  entityType,
  entityId,
  entityLabel = '',
  unitId = 'UNIT-1',
  department = '',
  previousValues = null,
  newValues = null,
  details = '',
  user = null,
}) {
  try {
    const actor = user || req?.user || {};
    const userId = String(actor.employeeId || actor._id || actor.id || 'SYSTEM');
    const userName = String(actor.name || 'System Engine');
    const userRole = String(actor.role || 'SYSTEM');
    const ipAddress =
      req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
      req?.ip ||
      req?.socket?.remoteAddress ||
      '127.0.0.1';

    const GhgAuditLog = getGhgAuditLogModel(req?.companyDb || null);

    const logEntry = {
      logId: `GHG-LOG-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      userId,
      userName,
      userRole,
      unitId: String(unitId || req?.activeUnitId || actor.unitId || 'UNIT-1').toUpperCase(),
      department: String(department || ''),
      action: String(action),
      entityType: String(entityType),
      entityId: String(entityId),
      entityLabel: String(entityLabel || ''),
      previousValues,
      newValues,
      details: String(details || ''),
      ipAddress: String(ipAddress),
      isImmutable: true,
      createdAt: new Date(),
    };

    await GhgAuditLog.create(logEntry);
    return logEntry;
  } catch (err) {
    console.warn('[GHG AuditLog] Warning recording audit log:', err.message);
    return null;
  }
}

module.exports = { logGhgEvent };
