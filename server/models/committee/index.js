const mongoose = require('mongoose');
const { companyContextStorage } = require('../unitModels');

const CommitteeMeeting = require('./CommitteeMeeting');
const CommitteeMeetingAction = require('./CommitteeMeetingAction');

const getCompanyCommitteeModel = (modelKey, schema, collectionName, targetConn = null) => {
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
  getCommitteeMeetingModel: (conn = null) =>
    getCompanyCommitteeModel('CommitteeMeeting', CommitteeMeeting.schema, 'committeeMeetings', conn),
  getCommitteeMeetingActionModel: (conn = null) =>
    getCompanyCommitteeModel('CommitteeMeetingAction', CommitteeMeetingAction.schema, 'committeeMeetingActions', conn),
};
