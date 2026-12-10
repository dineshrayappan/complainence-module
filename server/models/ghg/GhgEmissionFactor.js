const mongoose = require('mongoose');

const ghgEmissionFactorSchema = new mongoose.Schema(
  {
    factorCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    factorName: {
      type: String,
      required: true,
      trim: true,
    },
    scope: {
      type: String,
      enum: ['SCOPE_1', 'SCOPE_2', 'SCOPE_3'],
      required: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    activityUnit: {
      type: String,
      required: true,
      trim: true,
    },
    factorValue: {
      type: Number,
      required: true,
      min: 0,
    },
    factorUnit: {
      type: String,
      required: true,
      trim: true,
      default: 'kg CO2e/unit',
    },
    calculationMethod: {
      type: String,
      enum: ['SIMPLE_MULTIPLIER', 'GAS_BREAKDOWN_GWP', 'MARKET_BASED', 'LOCATION_BASED'],
      default: 'SIMPLE_MULTIPLIER',
    },
    // Optional gas-specific breakdown (kg gas per activity unit)
    co2Factor: { type: Number, default: null },
    ch4Factor: { type: Number, default: null },
    n2oFactor: { type: Number, default: null },
    refrigerantType: { type: String, default: '' },
    // GWP values (AR5/AR6 configurable)
    gwpStandard: { type: String, default: 'IPCC AR6' },
    gwpCo2: { type: Number, default: 1 },
    gwpCh4: { type: Number, default: 27.9 },
    gwpN2o: { type: Number, default: 273 },
    gwpRefrigerant: { type: Number, default: null },

    gasCoverage: {
      type: String,
      default: 'CO2, CH4, N2O (CO2e)',
      trim: true,
    },
    geographicApplicability: {
      type: String,
      default: 'India',
      trim: true,
      index: true,
    },
    sourceName: {
      type: String,
      required: true,
      trim: true,
    },
    sourceReference: {
      type: String,
      default: '',
      trim: true,
    },
    publicationYear: {
      type: Number,
      required: true,
    },
    effectiveFrom: {
      type: Date,
      required: true,
      index: true,
    },
    effectiveTo: {
      type: Date,
      default: null,
      index: true,
    },
    version: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
    previousVersionId: {
      type: String,
      default: null,
    },
    approvalStatus: {
      type: String,
      enum: ['Draft', 'Pending Review', 'Approved', 'Deprecated', 'Deactivated'],
      default: 'Draft',
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    approvedBy: { type: String, default: null },
    approvedByName: { type: String, default: null },
    approvedAt: { type: Date, default: null },
    reviewNotes: { type: String, default: '' },
    createdBy: { type: String, required: true },
    createdByName: { type: String, default: '' },
    updatedBy: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'ghg_emission_factors',
  }
);

ghgEmissionFactorSchema.index({ factorCode: 1, version: 1 }, { unique: true });
ghgEmissionFactorSchema.index({ scope: 1, category: 1, activityUnit: 1, approvalStatus: 1, isActive: 1 });

module.exports = mongoose.model('GhgEmissionFactor', ghgEmissionFactorSchema);
