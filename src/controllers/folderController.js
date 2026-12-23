const { Readable } = require('stream');
const { pipeline } = require('stream/promises');
const mongoose = require('mongoose');
const FolderUpload = require('../models/FolderUpload');
const HttpError = require('../utils/httpError');
const { compressFolder } = require('../services/compression');
const { sanitizeRelativePath, makeUnique, getFolderName } = require('../utils/paths');
const { MAX_RAW_BYTES, MAX_ARCHIVE_BYTES, MAX_DOCUMENT_BYTES } = require('../config/constants');

const parsePaths = (raw, expected) => {
  let paths;
  try {
    paths = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'The list of file paths is missing or invalid.');
  }
  if (!Array.isArray(paths) || paths.length !== expected || !paths.every((item) => typeof item === 'string')) {
    throw new HttpError(400, 'The list of file paths does not match the uploaded files.');
  }
  return paths;
};

const toEntries = (files, paths) => {
  const used = new Set();
  return files.map((file, index) => {
    const relativePath = sanitizeRelativePath(paths[index]) || sanitizeRelativePath(file.originalname) || 'file';
    return { path: makeUnique(relativePath, used), buffer: file.buffer, mimeType: file.mimetype };
  });
};

const toSummary = (document) => {
  const { archiveData, ...summary } = document.toObject();
  return summary;
};

const assertDocumentFits = (document) => {
  if (mongoose.mongo.BSON.calculateObjectSize(document.toObject()) > MAX_DOCUMENT_BYTES) {
    throw new HttpError(413, 'The archive and file list together exceed the MongoDB 16 MB document limit. Upload a smaller folder.');
  }
};

const uploadFolder = async (req, res) => {
  try {
    const files = req.files || [];
    if (!files.length) throw new HttpError(400, 'No files were uploaded.');

    const originalSizeBytes = files.reduce((total, file) => total + file.size, 0);
    if (originalSizeBytes > MAX_RAW_BYTES) {
      throw new HttpError(413, 'The folder is larger than the 50 MB upload limit.');
    }

    const entries = toEntries(files, parsePaths(req.body.paths, files.length));
    const { archive, underTarget, imagesOptimized, note } = await compressFolder(entries);

    if (archive.length > MAX_ARCHIVE_BYTES) {
      const size = (archive.length / 1024 / 1024).toFixed(1);
      throw new HttpError(
        413,
        `Even after compression the archive is ${size} MB, above the 15 MB limit for storing a file in a MongoDB document. Nothing was saved.`
      );
    }

    const document = new FolderUpload({
      folderName: getFolderName(entries.map((entry) => entry.path)),
      originalSizeBytes,
      compressedSizeBytes: archive.length,
      compressionRatio: Number((originalSizeBytes / archive.length).toFixed(2)),
      compressedUnder1MB: underTarget,
      compressionNote: note,
      imagesOptimized,
      fileCount: entries.length,
      files: entries.map((entry, index) => ({
        relativePath: entry.path,
        originalSize: files[index].size,
        mimeType: entry.mimeType
      })),
      archiveData: archive
    });

    assertDocumentFits(document);
    await document.save();
    res.status(201).json(toSummary(document));
  } finally {
    req.files = undefined;
  }
};

const listFolders = async (req, res) => {
  const folders = await FolderUpload.find().select('-archiveData').sort({ createdAt: -1 }).lean();
  res.json(folders);
};

const assertValidId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid folder id.');
};

const downloadFolder = async (req, res) => {
  assertValidId(req.params.id);
  const folder = await FolderUpload.findById(req.params.id).select('folderName archiveData');
  if (!folder) throw new HttpError(404, 'Folder not found.');

  res.attachment(`${folder.folderName}.zip`);
  res.set({ 'Content-Type': 'application/zip', 'Content-Length': folder.archiveData.length });
  await pipeline(Readable.from([folder.archiveData]), res);
};

const deleteFolder = async (req, res) => {
  assertValidId(req.params.id);
  const deleted = await FolderUpload.findByIdAndDelete(req.params.id).select('_id');
  if (!deleted) throw new HttpError(404, 'Folder not found.');
  res.json({ id: req.params.id });
};

module.exports = { uploadFolder, listFolders, downloadFolder, deleteFolder };
