const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema(
  {
    relativePath: { type: String, required: true },
    originalSize: { type: Number, required: true },
    mimeType: { type: String, default: 'application/octet-stream' }
  },
  { _id: false }
);

const folderUploadSchema = new mongoose.Schema(
  {
    folderName: { type: String, required: true },
    originalSizeBytes: { type: Number, required: true },
    compressedSizeBytes: { type: Number, required: true },
    compressionRatio: { type: Number },
    compressedUnder1MB: { type: Boolean },
    compressionNote: { type: String },
    imagesOptimized: { type: Number, default: 0 },
    fileCount: { type: Number, required: true },
    files: [fileSchema],
    archiveData: { type: Buffer, required: true },
    createdAt: { type: Date, default: Date.now, index: true }
  },
  { versionKey: false }
);

module.exports = mongoose.model('FolderUpload', folderUploadSchema);
