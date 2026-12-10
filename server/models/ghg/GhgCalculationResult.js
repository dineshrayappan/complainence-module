const mongoose = require('mongoose');

const ghgCalculationResultSchema = new mongoose.Schema(
  {
    calculationId: {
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
    scope: {
      type: String,
      enum: ['SCOPE_1', 'SCOPE_2', 'SCOPE_3'],
      required: true,
      index: true,
    },
    scope2Method: {
      type: String,
      default: 'LOCATION_BASED',
    },
    activityCategory: {
      type: String,
      required: true,
    },
    // Original input preserved
    originalQuantity: {
      type: Number,
      required: true,
    },
    originalUnit: {
      type: String,
      required: true,
    },
    // Unit conversion details
    convertedQuantity: {
      type: Number,
      required: true,
    },
    convertedUnit: {
      type: String,
      required: true,
    },
    unitConversionFactor: {
      type: Number,
      required: true,
      default: 1,
    },
    // Factor snapshot (preserved even if factor master updates later)
    emissionFactorId: {
      type: String,
      default: null,
    },
    factorCode: {
      type: String,
      required: true,
    },
    factorName: {
      type: String,
      required: true,
    },
    factorVersion: {
      type: Number,
      required: true,
    },
    factorValue: {
      type: Number,
      required: true,
    },
    factorUnit: {
      type: String,
      required: true,
    },
    factorSource: {
      type: String,
      default: '',
    },
    factorReference: {
      type: String,
      default: '',
    },
    calculationMethod: {
      type: String,
      default: 'SIMPLE_MULTIPLIER',
    },
    formulaApplied: {
      type: String,
      required: true,
    },
    // Gas-specific breakdown (in kg)
    co2Kg: { type: Number, default: 0 },
    ch4Kg: { type: Number, default: 0 },
    n2oKg: { type: Number, default: 0 },
    gwpApplied: { type: mongoose.Schema.Types.Mixed, default: {} },

    totalKgCo2e: {
      type: Number,
      required: true,
    },
    totalTCo2e: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ['VALID', 'SUPERSEDED', 'ERROR'],
      default: 'VALID',
      index: true,
    },
    isLocked: {
      type: Boolean,
      default: false,
    },
    errorMessage: {
      type: String,
      default: '',
    },
    calculatedBy: {
      type: String,
      required: true,
    },
    calculatedByName: {
      type: String,
      default: '',
    },
    recalculationReason: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
    collection: 'ghg_calculation_results',
  }
);

ghgCalculationResultSchema.index({ activityRecordId: 1, status: 1 });

module.exports = mongoose.model('GhgCalculationResult', ghgCalculationResultSchema);
