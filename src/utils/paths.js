const path = require('path');

const sanitizeSegment = (segment) => segment.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_');

const sanitizeRelativePath = (value) =>
  String(value)
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment && segment !== '.' && segment !== '..')
    .map(sanitizeSegment)
    .join('/');

const makeUnique = (relativePath, used) => {
  const { dir, name, ext } = path.posix.parse(relativePath);
  let candidate = relativePath;
  for (let index = 2; used.has(candidate.toLowerCase()); index += 1) {
    candidate = path.posix.join(dir, `${name} (${index})${ext}`);
  }
  used.add(candidate.toLowerCase());
  return candidate;
};

const getFolderName = (relativePaths) => {
  const roots = new Set(relativePaths.map((item) => (item.includes('/') ? item.split('/')[0] : '')));
  const [root] = roots;
  return roots.size === 1 && root ? root : 'folder';
};

module.exports = { sanitizeRelativePath, makeUnique, getFolderName };
