/**
 * Chrome Storage Utilities
 * Wraps chrome.storage.local with Promise API
 */

const MAX_HISTORY_ENTRIES = 100;

const DEFAULT_SETTINGS = {
  includeMetadata: true,
  filenameFormat: 'timestamp_title',
  imageHandling: 'link',
  theme: 'auto',
  autoClearHistory: 'never',
  notificationSound: true
};

/**
 * Get a value from chrome.storage.local
 * @param {string|string[]} keys
 * @returns {Promise<Object>}
 */
function storageGet(keys) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(keys, (result) => {
      if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
      else resolve(result);
    });
  });
}

/**
 * Set values in chrome.storage.local
 * @param {Object} items
 * @returns {Promise<void>}
 */
function storageSet(items) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set(items, () => {
      if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
      else resolve();
    });
  });
}

/**
 * Remove keys from chrome.storage.local
 * @param {string|string[]} keys
 * @returns {Promise<void>}
 */
function storageRemove(keys) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.remove(keys, () => {
      if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
      else resolve();
    });
  });
}

// ─── Settings ────────────────────────────────

async function getSettings() {
  const result = await storageGet('settings');
  return Object.assign({}, DEFAULT_SETTINGS, result.settings || {});
}

async function saveSettings(settings) {
  const current = await getSettings();
  await storageSet({ settings: Object.assign({}, current, settings) });
}

// ─── Download History ─────────────────────────

async function getHistory() {
  const result = await storageGet('downloadHistory');
  return result.downloadHistory || [];
}

/**
 * Add an entry to download history
 * @param {Object} entry - { title, platform, fileSize, type, status }
 */
async function addHistoryEntry(entry) {
  let history = await getHistory();
  const newEntry = {
    id: generateId(),
    title: entry.title || 'Untitled',
    platform: entry.platform || 'Unknown',
    downloadedAt: new Date().toISOString(),
    fileSize: entry.fileSize || 'Unknown',
    type: entry.type || 'current',
    status: entry.status || 'success'
  };
  history.unshift(newEntry);
  // Keep max entries
  if (history.length > MAX_HISTORY_ENTRIES) {
    history = history.slice(0, MAX_HISTORY_ENTRIES);
  }
  await storageSet({ downloadHistory: history });
  return newEntry;
}

async function removeHistoryEntry(id) {
  let history = await getHistory();
  history = history.filter(e => e.id !== id);
  await storageSet({ downloadHistory: history });
}

async function clearHistory() {
  await storageSet({ downloadHistory: [] });
}

/**
 * Auto-clear history entries older than specified days
 * @param {number} days - 0 = never clear
 */
async function autoClearHistory(days) {
  if (!days || days <= 0) return;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  let history = await getHistory();
  history = history.filter(e => new Date(e.downloadedAt).getTime() > cutoff);
  await storageSet({ downloadHistory: history });
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}
