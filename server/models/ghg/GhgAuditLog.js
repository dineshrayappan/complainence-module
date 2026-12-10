const mongoose = require('mongoose');

const ghgAuditLogSchema = new mongoose.Schema(
  {
    logId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    userId: {
      type: String,
      required: true,
      index: true,
    },
    userName: {
      type: String,
      required: true,
    },
    userRole: {
      type: String,
      required: true,
    },
    unitId: {
      type: String,
      default: 'UNIT-1',
      index: true,
    },
    department: {
      type: String,
      default: '',
    },
    action: {
      type: String,
      required: true,
      index: true,
    },
    entityType: {
      type: String,
      enum: [
        'ACTIVITY_RECORD',
        'EMISSION_FACTOR',
        'CALCULATION',
        'APPROVAL',
        'REDUCTION_TARGET',
        'IMPORT_BATCH',
        'CATEGORY',
        'ATTACHMENT',
      ],
      required: true,
      index: true,
    },
    entityId: {
      type: String,
      required: true,
      index: true,
    },
    entityLabel: {
      type: String,
      default: '',
    },
    previousValues: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    newValues: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    details: {
      type: String,
      default: '',
    },
    ipAddress: {
      type: String,
      default: '127.0.0.1',
    },
    isImmutable: {
      type: Boolean,
      default: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
      index: true,
    },
  },
  {
    collection: 'ghg_audit_logs',
  }
);

// Prevent ordinary updates or deletions on immutable GHG audit logs
ghgAuditLogSchema.pre('findOneAndUpdate', function () {
  throw new Error('GHG Audit Logs are immutable and cannot be modified.');
});
ghgAuditLogSchema.pre('updateOne', function () {
  throw new Error('GHG Audit Logs are immutable and cannot be modified.');
});
ghgAuditLogSchema.pre('deleteOne', function () {
  throw new Error('GHG Audit Logs are immutable and cannot be deleted.');
});
ghgAuditLogSchema.pre('findOneAndDelete', function () {
  throw new Error('GHG Audit Logs are immutable and cannot be deleted.');
});

module.exports = mongoose.model('GhgAuditLog', ghgAuditLogSchema);
