const MB = 1024 * 1024;
const MAX_RAW_BYTES = 50 * MB;
const MAX_FILES = 5000;
const HEALTH_INTERVAL_MS = 5000;

const byId = (id) => document.getElementById(id);

const elements = {
  statusDot: byId('status-dot'),
  statusText: byId('status-text'),
  statusHint: byId('status-hint'),
  input: byId('folder-input'),
  preview: byId('preview'),
  message: byId('message'),
  uploadButton: byId('upload-button'),
  progress: byId('progress'),
  progressLabel: byId('progress-label'),
  progressPercent: byId('progress-percent'),
  progressBar: byId('progress-bar'),
  result: byId('result'),
  list: byId('folder-list'),
  listState: byId('list-state'),
  refreshButton: byId('refresh-button'),
  template: byId('folder-template')
};

const state = { files: [], uploading: false, connected: null };

const formatSize = (bytes) => {
  if (bytes >= MB) return `${(bytes / MB).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
};

const formatSaved = (original, compressed) => {
  if (!original) return '0%';
  const saved = ((original - compressed) / original) * 100;
  return saved >= 0 ? `${saved.toFixed(1)}%` : '0% (ZIP overhead)';
};

const createBadge = (underTarget, note) => {
  const badge = document.createElement('span');
  badge.className = `rounded-full px-3 py-1 text-xs font-medium ${
    underTarget ? 'bg-emerald-500/20 text-emerald-200' : 'bg-amber-500/20 text-amber-200'
  }`;
  badge.textContent = underTarget ? 'Under 1 MB' : 'Over 1 MB';
  badge.title = note || '';
  return badge;
};

const showMessage = (text) => {
  elements.message.textContent = text;
  elements.message.classList.toggle('hidden', !text);
};

const request = async (url, options) => {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
};

const renderStatus = (connected, hint) => {
  elements.statusDot.className = `h-2.5 w-2.5 rounded-full ${connected ? 'bg-emerald-400' : 'bg-rose-500'}`;
  elements.statusText.textContent = connected ? 'MongoDB connected' : 'MongoDB disconnected';
  elements.statusText.className = connected ? 'text-emerald-300' : 'text-rose-300';
  elements.statusHint.textContent = hint || '';
  elements.statusHint.classList.toggle('hidden', connected);
};

const checkHealth = async () => {
  let connected = false;
  let hint = 'The server is not responding. Make sure it is running.';
  try {
    const response = await fetch('/api/health', { cache: 'no-store' });
    const data = await response.json();
    connected = data.database === 'connected';
    hint = data.hint;
  } catch {
    connected = false;
  }
  const changed = state.connected !== connected;
  state.connected = connected;
  renderStatus(connected, hint);
  if (changed) loadFolders();
};

const setListState = (text) => {
  elements.listState.textContent = text;
  elements.listState.classList.toggle('hidden', !text);
};

const buildFileRow = ({ relativePath, originalSize }) => {
  const row = document.createElement('li');
  row.className = 'flex justify-between gap-3';
  const name = document.createElement('span');
  name.className = 'break-all';
  name.textContent = relativePath;
  const size = document.createElement('span');
  size.className = 'shrink-0 text-slate-500';
  size.textContent = formatSize(originalSize);
  row.append(name, size);
  return row;
};

const deleteFolder = async (folder, button) => {
  if (!window.confirm(`Delete "${folder.folderName}" from MongoDB? This cannot be undone.`)) return;
  button.disabled = true;
  try {
    await request(`/api/folders/${folder._id}`, { method: 'DELETE' });
    await loadFolders();
  } catch (error) {
    button.disabled = false;
    window.alert(error.message);
  }
};

const buildFolderCard = (folder) => {
  const card = elements.template.content.firstElementChild.cloneNode(true);
  const field = (name) => card.querySelector(`[data-field="${name}"]`);

  field('name').textContent = folder.folderName;
  field('badge').replaceWith(createBadge(folder.compressedUnder1MB, folder.compressionNote));
  field('meta').textContent = `${new Date(folder.createdAt).toLocaleString()} · ${folder.fileCount} file(s)`;
  field('sizes').textContent = `${formatSize(folder.originalSizeBytes)} → ${formatSize(folder.compressedSizeBytes)} · ${formatSaved(folder.originalSizeBytes, folder.compressedSizeBytes)} saved`;
  field('note').textContent = folder.compressionNote || '';
  field('download').href = `/api/folders/${folder._id}/download`;

  const deleteButton = field('delete');
  deleteButton.addEventListener('click', () => deleteFolder(folder, deleteButton));

  const details = card.querySelector('details');
  details.addEventListener('toggle', () => {
    const files = field('files');
    if (details.open && !files.childElementCount) files.append(...folder.files.map(buildFileRow));
  });

  return card;
};

let listRequest = 0;

const loadFolders = async () => {
  listRequest += 1;
  const current = listRequest;
  try {
    const folders = await request('/api/folders', { cache: 'no-store' });
    if (current !== listRequest) return;
    elements.list.replaceChildren(...folders.map(buildFolderCard));
    setListState(folders.length ? '' : 'No folders saved yet.');
  } catch (error) {
    if (current !== listRequest) return;
    elements.list.replaceChildren();
    setListState(error.message);
  }
};

const selectFolder = () => {
  state.files = Array.from(elements.input.files);
  elements.result.classList.add('hidden');
  showMessage('');

  const hasFiles = state.files.length > 0;
  elements.preview.classList.toggle('hidden', !hasFiles);
  elements.preview.classList.toggle('grid', hasFiles);
  elements.uploadButton.disabled = !hasFiles;
  if (!hasFiles) return;

  const totalSize = state.files.reduce((total, file) => total + file.size, 0);
  byId('preview-name').textContent = state.files[0].webkitRelativePath.split('/')[0] || 'folder';
  byId('preview-count').textContent = state.files.length;
  byId('preview-size').textContent = formatSize(totalSize);

  if (totalSize > MAX_RAW_BYTES || state.files.length > MAX_FILES) {
    elements.uploadButton.disabled = true;
    showMessage(`This folder exceeds the limit of ${formatSize(MAX_RAW_BYTES)} or ${MAX_FILES} files.`);
  }
};

const setProgress = (label, percent) => {
  const processing = percent === null;
  elements.progressLabel.textContent = label;
  elements.progressPercent.textContent = processing ? '' : `${percent}%`;
  elements.progressBar.style.width = processing ? '100%' : `${percent}%`;
  elements.progressBar.classList.toggle('pulse-bar', processing);
};

const sendFolder = (files) =>
  new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('paths', JSON.stringify(files.map((file) => file.webkitRelativePath || file.name)));
    files.forEach((file) => form.append('files', file, file.name));

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/folders/upload');
    xhr.responseType = 'json';
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) setProgress('Uploading...', Math.round((event.loaded / event.total) * 100));
    });
    xhr.upload.addEventListener('load', () => setProgress('Compressing and saving to MongoDB...', null));
    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.response);
      else reject(new Error(xhr.response?.error || `Upload failed (${xhr.status})`));
    });
    xhr.addEventListener('error', () => reject(new Error('Network error. A file may have changed or the server is unreachable.')));
    xhr.send(form);
  });

const showResult = (folder) => {
  byId('result-title').textContent = `Saved "${folder.folderName}"`;
  byId('result-badge').replaceChildren(createBadge(folder.compressedUnder1MB, folder.compressionNote));
  byId('result-original').textContent = formatSize(folder.originalSizeBytes);
  byId('result-compressed').textContent = formatSize(folder.compressedSizeBytes);
  byId('result-saved').textContent = formatSaved(folder.originalSizeBytes, folder.compressedSizeBytes);
  byId('result-note').textContent = folder.compressionNote;
  elements.result.classList.remove('hidden');
};

const uploadFolder = async () => {
  if (state.uploading || !state.files.length) return;
  state.uploading = true;
  elements.uploadButton.disabled = true;
  elements.input.disabled = true;
  elements.result.classList.add('hidden');
  elements.progress.classList.remove('hidden');
  showMessage('');
  setProgress('Uploading...', 0);

  try {
    showResult(await sendFolder(state.files));
    elements.input.value = '';
    state.files = [];
    elements.preview.classList.add('hidden');
    elements.preview.classList.remove('grid');
    await loadFolders();
  } catch (error) {
    showMessage(error.message);
    elements.uploadButton.disabled = false;
  } finally {
    state.uploading = false;
    elements.input.disabled = false;
    elements.progress.classList.add('hidden');
  }
};

elements.input.addEventListener('change', selectFolder);
elements.uploadButton.addEventListener('click', uploadFolder);
elements.refreshButton.addEventListener('click', loadFolders);

checkHealth();
setInterval(checkHealth, HEALTH_INTERVAL_MS);
