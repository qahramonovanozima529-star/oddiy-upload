const multer = require('multer');
const HttpError = require('../utils/httpError');
const { isDatabaseConnected } = require('../config/db');
const {
  MAX_RAW_BYTES,
  MAX_REQUEST_BYTES,
  MAX_PATHS_FIELD_BYTES,
  MAX_FILES
} = require('../config/constants');

const parser = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8',
  limits: {
    fileSize: MAX_RAW_BYTES,
    files: MAX_FILES,
    fields: 1,
    fieldSize: MAX_PATHS_FIELD_BYTES,
    parts: MAX_FILES + 1
  }
});

const checkRequest = (req, res, next) => {
  const reject = (error) => {
    req.resume();
    next(error);
  };

  if (!isDatabaseConnected()) {
    return reject(new HttpError(503, 'MongoDB is disconnected, so the folder cannot be saved. Try again once connected.'));
  }
  const length = Number(req.headers['content-length']);
  if (!length) return reject(new HttpError(411, 'The upload must declare its Content-Length.'));
  if (length > MAX_REQUEST_BYTES) return reject(new HttpError(413, 'The folder is larger than the 50 MB upload limit.'));
  return next();
};

module.exports = [checkRequest, parser.array('files', MAX_FILES)];
