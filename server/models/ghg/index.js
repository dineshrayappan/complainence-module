const mongoose = require('mongoose');
const { companyContextStorage } = require('../unitModels');

const GhgActivityRecord = require('./GhgActivityRecord');
const GhgActivityCategory = require('./GhgActivityCategory');
const GhgEmissionFactor = require('./GhgEmissionFactor');
const GhgCalculationResult = require('./GhgCalculationResult');
const GhgApprovalRecord = require('./GhgApprovalRecord');
const GhgReductionTarget = require('./GhgReductionTarget');
const GhgImportBatch = require('./GhgImportBatch');
const GhgAuditLog = require('./GhgAuditLog');

/**
 * Resolve a company-scoped Mongoose model bound to the active company connection
 * via AsyncLocalStorage or explicit targetConn, ensuring multi-company isolation.
 */
const getCompanyGhgModel = (modelKey, schema, collectionName, targetConn = null) => {
  let conn = targetConn;
  if (!conn) {
    const store = companyContextStorage.getStore();
    conn = store?.conn || mongoose.connection;
  }

  const dbPrefix = (conn.name || 'default').replace(/[^a-zA-Z0-9_]/g, '_');
  const scopedKey = `${dbPrefix}_${modelKey}`;

  if (conn.models && conn.models[scopedKey]) {
    return conn.models[scopedKey];
  }
  return conn.model(scopedKey, schema, collectionName);
};

module.exports = {
  getGhgActivityRecordModel: (conn = null) =>
    getCompanyGhgModel('GhgActivityRecord', GhgActivityRecord.schema, 'ghg_activity_records', conn),
  getGhgActivityCategoryModel: (conn = null) =>
    getCompanyGhgModel('GhgActivityCategory', GhgActivityCategory.schema, 'ghg_activity_categories', conn),
  getGhgEmissionFactorModel: (conn = null) =>
    getCompanyGhgModel('GhgEmissionFactor', GhgEmissionFactor.schema, 'ghg_emission_factors', conn),
  getGhgCalculationResultModel: (conn = null) =>
    getCompanyGhgModel('GhgCalculationResult', GhgCalculationResult.schema, 'ghg_calculation_results', conn),
  getGhgApprovalRecordModel: (conn = null) =>
    getCompanyGhgModel('GhgApprovalRecord', GhgApprovalRecord.schema, 'ghg_approval_records', conn),
  getGhgReductionTargetModel: (conn = null) =>
    getCompanyGhgModel('GhgReductionTarget', GhgReductionTarget.schema, 'ghg_reduction_targets', conn),
  getGhgImportBatchModel: (conn = null) =>
    getCompanyGhgModel('GhgImportBatch', GhgImportBatch.schema, 'ghg_import_batches', conn),
  getGhgAuditLogModel: (conn = null) =>
    getCompanyGhgModel('GhgAuditLog', GhgAuditLog.schema, 'ghg_audit_logs', conn),
};
