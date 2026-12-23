const { Router } = require('express');
const upload = require('../middleware/upload');
const HttpError = require('../utils/httpError');
const { isDatabaseConnected } = require('../config/db');
const controller = require('../controllers/folderController');

const router = Router();

const requireDatabase = (req, res, next) =>
  next(isDatabaseConnected() ? undefined : new HttpError(503, 'MongoDB is disconnected.'));

router.post('/upload', upload, controller.uploadFolder);
router.get('/', requireDatabase, controller.listFolders);
router.get('/:id/download', requireDatabase, controller.downloadFolder);
router.delete('/:id', requireDatabase, controller.deleteFolder);

module.exports = router;
