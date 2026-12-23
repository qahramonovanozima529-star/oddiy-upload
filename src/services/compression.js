const path = require('path');
const { ZipArchive } = require('archiver');
const sharp = require('sharp');
const {
  TARGET_ARCHIVE_BYTES,
  IMAGE_EXTENSIONS,
  IMAGE_STEPS,
  IMAGE_CONCURRENCY
} = require('../config/constants');

const createZip = (entries) =>
  new Promise((resolve, reject) => {
    const archive = new ZipArchive({ zlib: { level: 9 } });
    const chunks = [];
    archive.on('data', (chunk) => chunks.push(chunk));
    archive.on('end', () => resolve(Buffer.concat(chunks)));
    archive.on('warning', reject);
    archive.on('error', reject);
    entries.forEach((entry) => archive.append(entry.buffer, { name: entry.path }));
    archive.finalize().catch(reject);
  });

const isImage = (entry) => IMAGE_EXTENSIONS.includes(path.posix.extname(entry.path).toLowerCase());

const isAnimatedPng = (buffer) => buffer.includes('acTL');

const encoders = {
  jpeg: (image, quality) => image.jpeg({ quality, mozjpeg: true }),
  png: (image, quality) => image.png({ quality, compressionLevel: 9, palette: true, effort: 8 }),
  webp: (image, quality) => image.webp({ quality, effort: 5 })
};

const optimizeImage = async (buffer, { quality, maxDimension }) => {
  try {
    const { format, pages } = await sharp(buffer).metadata();
    const encode = encoders[format];
    if (!encode || pages > 1 || (format === 'png' && isAnimatedPng(buffer))) return buffer;

    const resized = sharp(buffer)
      .rotate()
      .resize({ width: maxDimension, height: maxDimension, fit: 'inside', withoutEnlargement: true });
    const output = await encode(resized, quality).toBuffer();
    return output.length < buffer.length ? output : buffer;
  } catch (error) {
    console.warn(`[compression] Image kept as original: ${error.message}`);
    return buffer;
  }
};

const mapWithConcurrency = async (items, limit, task) => {
  const results = new Array(items.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
};

const buildNote = ({ underTarget, hasImages, imagesOptimized }) => {
  if (underTarget) {
    return imagesOptimized
      ? `Fits the 1 MB target after recompressing ${imagesOptimized} image(s) with reduced quality or size.`
      : 'Fits the 1 MB target with lossless ZIP compression.';
  }
  return hasImages
    ? 'Still over 1 MB after maximum image compression. The remaining files (such as video, audio, archives, executables or many images) cannot shrink further.'
    : 'Still over 1 MB after maximum ZIP compression. The folder holds files that cannot shrink further, such as video, audio, archives, executables or large data.';
};

const compressFolder = async (entries) => {
  let archive = await createZip(entries);
  let imagesOptimized = 0;
  const hasImages = entries.some(isImage);

  if (archive.length > TARGET_ARCHIVE_BYTES && hasImages) {
    for (const step of IMAGE_STEPS) {
      let changed = 0;
      const optimized = await mapWithConcurrency(entries, IMAGE_CONCURRENCY, async (entry) => {
        if (!isImage(entry)) return entry;
        const buffer = await optimizeImage(entry.buffer, step);
        if (buffer !== entry.buffer) changed += 1;
        return { path: entry.path, buffer };
      });
      const candidate = await createZip(optimized);
      if (candidate.length < archive.length) {
        archive = candidate;
        imagesOptimized = changed;
      }
      if (archive.length <= TARGET_ARCHIVE_BYTES) break;
    }
  }

  const underTarget = archive.length <= TARGET_ARCHIVE_BYTES;

  return {
    archive,
    underTarget,
    imagesOptimized,
    note: buildNote({ underTarget, hasImages, imagesOptimized })
  };
};

module.exports = { compressFolder };
