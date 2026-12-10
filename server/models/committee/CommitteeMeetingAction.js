const mongoose = require('mongoose');

const committeeMeetingActionSchema = new mongoose.Schema(
  {
    actionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    meetingRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CommitteeMeeting',
      required: true,
      index: true,
    },
    meetingId: {
      type: String,
      required: true,
      index: true,
    },
    // Snapshots preserved even if meeting/department/employee changes
    committeeName: { type: String, required: true, trim: true, index: true },
    meetingTitle: { type: String, required: true, trim: true },
    meetingDate: { type: Date, required: true },
    unitId: { type: String, required: true, uppercase: true, index: true },
    decisionRefId: { type: String, default: '' },

    actionDescription: {
      type: String,
      required: true,
      trim: true,
    },
    assignedDepartment: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    assignedPerson: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    assignedPersonId: {
      type: String,
      default: '',
      trim: true,
    },
    targetCompletionDate: {
      type: Date,
      required: true,
      index: true,
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Medium',
    },
    actionStatus: {
      type: String,
      enum: ['Open', 'In Progress', 'Completed', 'Overdue'],
      default: 'Open',
      index: true,
    },
    completionRemarks: {
      type: String,
      default: '',
      trim: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    completionProof: {
      fileName: { type: String, default: '' },
      mimeType: { type: String, default: '' },
      size: { type: Number, default: 0 },
      dataUrl: { type: String, default: '' },
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    createdBy: { type: String, required: true },
    createdByName: { type: String, default: '' },
    updatedBy: { type: String, default: '' },
    updatedByName: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'committeeMeetingActions',
  }
);

committeeMeetingActionSchema.index({ unitId: 1, actionStatus: 1, targetCompletionDate: 1 });

module.exports = mongoose.model('CommitteeMeetingAction', committeeMeetingActionSchema);
