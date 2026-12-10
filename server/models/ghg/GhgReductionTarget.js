const mongoose = require('mongoose');

const ghgReductionTargetSchema = new mongoose.Schema(
  {
    targetCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    targetName: {
      type: String,
      required: true,
      trim: true,
    },
    targetLevel: {
      type: String,
      enum: ['FACTORY', 'UNIT', 'DEPARTMENT', 'SCOPE'],
      required: true,
      index: true,
    },
    unitId: {
      type: String,
      default: 'ALL',
      index: true,
    },
    department: {
      type: String,
      default: 'ALL',
      trim: true,
    },
    scope: {
      type: String,
      enum: ['ALL', 'SCOPE_1', 'SCOPE_2', 'SCOPE_3'],
      default: 'ALL',
    },
    metricType: {
      type: String,
      enum: ['ABSOLUTE', 'INTENSITY'],
      default: 'ABSOLUTE',
    },
    intensityDenominatorUnit: {
      type: String,
      default: 'garment produced',
      trim: true,
    },
    baselineYear: {
      type: Number,
      required: true,
    },
    baselineEmissions: {
      type: Number,
      required: true,
      min: 0,
    },
    targetYear: {
      type: Number,
      required: true,
    },
    targetReductionPercentage: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    targetEmissions: {
      type: Number,
      required: true,
      min: 0,
    },
    reportingBoundary: {
      type: String,
      default: 'Operational Control (GHG Protocol Corporate Standard)',
      trim: true,
    },
    remarks: {
      type: String,
      default: '',
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: { type: String, required: true },
    createdByName: { type: String, default: '' },
    updatedBy: { type: String, default: '' },
    updatedByName: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'ghg_reduction_targets',
  }
);

module.exports = mongoose.model('GhgReductionTarget', ghgReductionTargetSchema);
