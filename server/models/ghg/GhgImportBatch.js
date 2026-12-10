const mongoose = require('mongoose');

const ghgImportBatchSchema = new mongoose.Schema(
  {
    batchId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    fileHash: {
      type: String,
      required: true,
      index: true,
    },
    fileName: {
      type: String,
      required: true,
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    unitId: {
      type: String,
      required: true,
      index: true,
    },
    totalRows: {
      type: Number,
      default: 0,
    },
    validRows: {
      type: Number,
      default: 0,
    },
    invalidRows: {
      type: Number,
      default: 0,
    },
    duplicateRows: {
      type: Number,
      default: 0,
    },
    importedCount: {
      type: Number,
      default: 0,
    },
    failedCount: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['PREVIEWED', 'IMPORTED', 'PARTIAL', 'FAILED'],
      default: 'PREVIEWED',
    },
    columnMapping: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    importedRecordIds: {
      type: [String],
      default: [],
    },
    errorRows: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },
    uploadedBy: { type: String, required: true },
    uploadedByName: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'ghg_import_batches',
  }
);

module.exports = mongoose.model('GhgImportBatch', ghgImportBatchSchema);
