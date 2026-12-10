const mongoose = require('mongoose');

const revisionSchema = new mongoose.Schema(
  {
    revisionNumber: { type: Number, required: true },
    changedAt: { type: Date, default: Date.now },
    changedBy: { type: String, required: true },
    changedByName: { type: String, default: '' },
    reason: { type: String, default: '' },
    previousSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { _id: false }
);

const ghgActivityRecordSchema = new mongoose.Schema(
  {
    recordNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    unitId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    unitName: {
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
    reportingMonth: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      index: true,
    },
    reportingYear: {
      type: Number,
      required: true,
      min: 2000,
      max: 2100,
      index: true,
    },
    financialYear: {
      type: String,
      default: '',
      index: true,
    },
    recordDate: {
      type: Date,
      required: true,
      index: true,
    },
    scope: {
      type: String,
      enum: ['SCOPE_1', 'SCOPE_2', 'SCOPE_3'],
      required: true,
      index: true,
    },
    scope2Method: {
      type: String,
      enum: ['LOCATION_BASED', 'MARKET_BASED', 'N/A'],
      default: 'LOCATION_BASED',
    },
    activityCategory: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    activityName: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    measurementUnit: {
      type: String,
      required: true,
      trim: true,
    },
    supplierOrSource: {
      type: String,
      default: '',
      trim: true,
    },
    referenceNumber: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    supportingDocument: {
      fileName: { type: String, default: '' },
      mimeType: { type: String, default: '' },
      size: { type: Number, default: 0 },
      dataUrl: { type: String, default: '' },
    },
    remarks: {
      type: String,
      default: '',
      trim: true,
    },
    // Production intensity optional linkage
    productionOutputUnits: {
      type: Number,
      default: null,
      min: 0,
    },
    // Workflow Status
    approvalStatus: {
      type: String,
      enum: ['Draft', 'Submitted', 'Under Review', 'Rejected', 'Resubmitted', 'Approved'],
      default: 'Draft',
      index: true,
    },
    submittedBy: { type: String, default: null },
    submittedByName: { type: String, default: '' },
    submittedAt: { type: Date, default: null },
    reviewedBy: { type: String, default: null },
    reviewedByName: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
    approvedBy: { type: String, default: null },
    approvedByName: { type: String, default: '' },
    approvedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: '' },
    approvalComments: { type: String, default: '' },

    // Calculation summary (denormalized from latest calculation for fast dashboard queries)
    latestCalculationId: { type: String, default: null },
    calculatedKgCo2e: { type: Number, default: 0 },
    calculatedTCo2e: { type: Number, default: 0 },
    appliedFactorVersion: { type: Number, default: null },
    appliedFactorName: { type: String, default: '' },
    calculationStatus: {
      type: String,
      enum: ['Pending', 'Calculated', 'Error'],
      default: 'Pending',
    },
    calculationError: { type: String, default: '' },

    // Excel Import & Duplicate prevention
    sourceType: {
      type: String,
      enum: ['MANUAL', 'EXCEL_IMPORT'],
      default: 'MANUAL',
    },
    importBatchId: {
      type: String,
      default: null,
      index: true,
    },
    duplicateFingerprint: {
      type: String,
      required: true,
      index: true,
    },
    revisionCount: {
      type: Number,
      default: 0,
    },
    revisions: {
      type: [revisionSchema],
      default: [],
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    createdBy: { type: String, required: true, index: true },
    createdByName: { type: String, default: '' },
    createdByRole: { type: String, default: '' },
    updatedBy: { type: String, default: '' },
    updatedByName: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'ghg_activity_records',
  }
);

ghgActivityRecordSchema.index({ unitId: 1, reportingYear: 1, reportingMonth: 1, approvalStatus: 1 });
ghgActivityRecordSchema.index({ unitId: 1, department: 1, scope: 1 });

module.exports = mongoose.model('GhgActivityRecord', ghgActivityRecordSchema);
