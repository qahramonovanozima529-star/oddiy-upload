const multer = require('multer');

const multerMessages = {
  LIMIT_FILE_SIZE: 'A file is larger than the 50 MB upload limit.',
  LIMIT_FILE_COUNT: 'The folder contains too many files (maximum 5000).',
  LIMIT_PART_COUNT: 'The folder contains too many files (maximum 5000).',
  LIMIT_FIELD_VALUE: 'The list of file paths is too large.'
};

const notFound = (req, res) => res.status(404).json({ error: 'Not found' });

const errorHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error instanceof multer.MulterError) {
    return res.status(413).json({ error: multerMessages[error.code] || error.message });
  }
  if (/multipart|unexpected end of form|boundary|request aborted/i.test(error.message)) {
    return res.status(400).json({ error: 'The upload was incomplete or malformed. Please try again.' });
  }
  if (error.status && error.status < 600) {
    return res.status(error.status).json({ error: error.message });
  }

  console.error(error);
  return res.status(500).json({ error: 'Something went wrong on the server.' });
};

module.exports = { notFound, errorHandler };
