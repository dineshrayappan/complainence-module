const mongoose = require('mongoose');

const ghgActivityCategorySchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    name: {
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
    allowedUnits: {
      type: [String],
      default: ['kWh'],
    },
    defaultUnit: {
      type: String,
      required: true,
      trim: true,
    },
    requiresSupplier: {
      type: Boolean,
      default: false,
    },
    requiresReferenceNumber: {
      type: Boolean,
      default: false,
    },
    requiresSupportingDoc: {
      type: Boolean,
      default: false,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    isSystemDefault: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: String,
      default: 'SYSTEM',
    },
    updatedBy: {
      type: String,
      default: 'SYSTEM',
    },
  },
  {
    timestamps: true,
    collection: 'ghg_activity_categories',
  }
);

ghgActivityCategorySchema.index({ scope: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('GhgActivityCategory', ghgActivityCategorySchema);
