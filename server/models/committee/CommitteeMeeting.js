const mongoose = require('mongoose');

const participantSchema = new mongoose.Schema(
  {
    employeeName: { type: String, required: true, trim: true },
    employeeId: { type: String, default: '', trim: true },
    department: { type: String, default: '', trim: true },
    designation: { type: String, default: '', trim: true },
    attendanceStatus: {
      type: String,
      enum: ['Present', 'Absent', 'Leave'],
      default: 'Present',
    },
  },
  { _id: true }
);

const photographSchema = new mongoose.Schema(
  {
    photoId: { type: String, required: true },
    fileName: { type: String, default: 'meeting-photo.jpg' },
    mimeType: { type: String, default: 'image/jpeg' },
    size: { type: Number, default: 0 },
    dataUrl: { type: String, required: true },
    caption: { type: String, default: '', trim: true },
    uploadedBy: { type: String, default: '' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const agendaSchema = new mongoose.Schema(
  {
    agendaId: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    presentedBy: { type: String, default: '', trim: true },
    discussionNotes: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const discussionDecisionSchema = new mongoose.Schema(
  {
    recordId: { type: String, required: true },
    topic: { type: String, required: true, trim: true },
    keyDetails: { type: String, default: '', trim: true },
    decisionTaken: { type: String, required: true, trim: true },
    responsibleDepartment: { type: String, default: '', trim: true },
    responsiblePerson: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const committeeMeetingSchema = new mongoose.Schema(
  {
    meetingId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    unitId: {
      type: String,
      required: true,
      default: 'UNIT-1',
      uppercase: true,
      index: true,
    },
    unitName: {
      type: String,
      default: 'Unit 1',
    },
    committeeName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    meetingTitle: {
      type: String,
      required: true,
      trim: true,
    },
    meetingType: {
      type: String,
      default: 'Regular Review',
      trim: true,
    },
    meetingDate: {
      type: Date,
      required: true,
      index: true,
    },
    startTime: {
      type: String,
      required: true,
      trim: true,
    },
    endTime: {
      type: String,
      default: '',
      trim: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    coordinatorName: {
      type: String,
      required: true,
      trim: true,
    },
    coordinatorId: {
      type: String,
      default: '',
      trim: true,
    },
    department: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    referenceNumber: {
      type: String,
      default: '',
      trim: true,
    },
    status: {
      type: String,
      enum: ['Scheduled', 'Completed', 'Cancelled'],
      default: 'Scheduled',
      index: true,
    },
    participants: {
      type: [participantSchema],
      default: [],
    },
    photographs: {
      type: [photographSchema],
      default: [],
    },
    agenda: {
      type: [agendaSchema],
      default: [],
    },
    discussionsAndDecisions: {
      type: [discussionDecisionSchema],
      default: [],
    },
    actionItemIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'CommitteeMeetingAction',
      default: [],
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: null },
    createdBy: { type: String, required: true },
    createdByName: { type: String, default: '' },
    updatedBy: { type: String, default: '' },
    updatedByName: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'committeeMeetings',
  }
);

committeeMeetingSchema.index({ unitId: 1, meetingDate: -1, status: 1 });

module.exports = mongoose.model('CommitteeMeeting', committeeMeetingSchema);
