const mongoose = require('mongoose');

const ghgApprovalRecordSchema = new mongoose.Schema(
  {
    approvalId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    activityRecordId: {
      type: String,
      required: true,
      index: true,
    },
    recordNumber: {
      type: String,
      required: true,
      index: true,
    },
    unitId: {
      type: String,
      required: true,
      index: true,
    },
    department: {
      type: String,
      required: true,
    },
    action: {
      type: String,
      enum: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RESUBMITTED'],
      required: true,
    },
    previousStatus: {
      type: String,
      required: true,
    },
    newStatus: {
      type: String,
      required: true,
    },
    actorId: {
      type: String,
      required: true,
    },
    actorName: {
      type: String,
      required: true,
    },
    actorRole: {
      type: String,
      required: true,
    },
    comments: {
      type: String,
      default: '',
      trim: true,
    },
    rejectionReason: {
      type: String,
      default: '',
      trim: true,
    },
    actionTimestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'ghg_approval_records',
  }
);

ghgApprovalRecordSchema.index({ activityRecordId: 1, actionTimestamp: -1 });

module.exports = mongoose.model('GhgApprovalRecord', ghgApprovalRecordSchema);
