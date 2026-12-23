const MB = 1024 * 1024;

module.exports = {
  TARGET_ARCHIVE_BYTES: MB,
  MAX_ARCHIVE_BYTES: 15 * MB,
  MAX_DOCUMENT_BYTES: 16 * MB - 16 * 1024,
  MAX_RAW_BYTES: 50 * MB,
  MAX_REQUEST_BYTES: 56 * MB,
  MAX_PATHS_FIELD_BYTES: 4 * MB,
  MAX_FILES: 5000,
  IMAGE_EXTENSIONS: ['.jpg', '.jpeg', '.png', '.webp'],
  IMAGE_STEPS: [
    { quality: 75, maxDimension: 1600 },
    { quality: 55, maxDimension: 1200 },
    { quality: 35, maxDimension: 800 },
    { quality: 20, maxDimension: 600 }
  ],
  IMAGE_CONCURRENCY: 4
};
