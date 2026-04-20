/**
 * File Download Utilities
 */

/**
 * Download Markdown content as a .md file
 * @param {string} content
 * @param {string} filePath - e.g. "2024-01-15_chat/conversation.md" or "2024-01-15_chat.md"
 * @returns {Promise<{success: boolean, fileSize: string, downloadId: number}>}
 */
async function downloadMarkdown(content, filePath) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const fileSize = formatFileSize(blob.size);

  return new Promise((resolve, reject) => {
    chrome.downloads.download(
      { url, filename: sanitizePath(filePath), saveAs: false, conflictAction: 'uniquify' },
      (downloadId) => {
        URL.revokeObjectURL(url);
        if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
        else resolve({ success: true, downloadId, fileSize });
      }
    );
  });
}

/**
 * Download a remote URL (image or file) into a given path.
 * Works for https:// and data: URLs.
 * @param {string} srcUrl  - original URL (https or data URI)
 * @param {string} destPath - e.g. "2024-01-15_chat/images/image-001.png"
 * @returns {Promise<boolean>} true on success
 */
async function downloadAsset(srcUrl, destPath) {
  if (!srcUrl) return false;

  let downloadUrl = srcUrl;

  // data: URI → convert to blob URL
  if (srcUrl.startsWith('data:')) {
    try {
      const res  = await fetch(srcUrl);
      const blob = await res.blob();
      downloadUrl = URL.createObjectURL(blob);
    } catch (e) {
      console.warn('[ChatExporter] data URI fetch failed:', e);
      return false;
    }
  }

  // blob: URLs from other tabs can't be fetched — skip
  if (srcUrl.startsWith('blob:') && !downloadUrl.startsWith('blob:')) {
    console.warn('[ChatExporter] Skipping cross-tab blob URL:', srcUrl);
    return false;
  }

  return new Promise((resolve) => {
    chrome.downloads.download(
      { url: downloadUrl, filename: sanitizePath(destPath), saveAs: false, conflictAction: 'uniquify' },
      (downloadId) => {
        if (srcUrl.startsWith('data:')) URL.revokeObjectURL(downloadUrl);
        if (chrome.runtime.lastError) {
          console.warn('[ChatExporter] Asset download failed:', destPath, chrome.runtime.lastError.message);
          resolve(false);
        } else {
          resolve(true);
        }
      }
    );
  });
}

/**
 * Download a full conversation bundle: markdown + images + attached files.
 * If the conversation has assets, files go into a subfolder.
 *
 * Folder layout (with assets):
 *   {baseName}/
 *     {baseName}.md
 *     images/image-001.png
 *     files/document.pdf
 *
 * Folder layout (no assets):
 *   {baseName}.md  (flat)
 *
 * @param {Object} conversation  - conversation object from content.js
 * @param {string} markdownContent - already-generated markdown text
 * @param {string} baseName      - e.g. "2024-01-15_my-chat"
 * @param {Object} settings
 * @param {Function} onProgress  - optional (step, total) => void
 * @returns {Promise<{success: boolean, fileSize: string, assetsDownloaded: number}>}
 */
async function downloadConversationBundle(conversation, markdownContent, baseName, settings, onProgress) {
  const images = (conversation.images || []).filter(img =>
    img.src && !img.src.startsWith('blob:')  // skip unresolvable blob URLs
  );
  const files = conversation.files || [];
  const hasAssets = images.length > 0 || files.length > 0;

  const totalSteps = 1 + images.length + files.length;
  let step = 0;

  const report = (label) => {
    step++;
    if (onProgress) onProgress(step, totalSteps, label);
  };

  // ── 1. Markdown file ────────────────────────────────
  const mdPath = hasAssets ? `${baseName}/${baseName}.md` : `${baseName}.md`;
  const mdResult = await downloadMarkdown(markdownContent, mdPath);
  report('Saved markdown');

  let assetsDownloaded = 0;

  // ── 2. Images ───────────────────────────────────────
  if (images.length > 0 && settings.imageHandling !== 'skip') {
    for (const img of images) {
      const destPath = `${baseName}/images/${img.localName}`;
      const ok = await downloadAsset(img.src, destPath);
      if (ok) assetsDownloaded++;
      report(`Image: ${img.localName}`);
      await sleep(150); // small delay to avoid overwhelming downloads
    }
  }

  // ── 3. Attached files ───────────────────────────────
  for (const file of files) {
    const destPath = `${baseName}/files/${file.filename}`;
    const ok = await downloadAsset(file.href, destPath);
    if (ok) assetsDownloaded++;
    report(`File: ${file.filename}`);
    await sleep(150);
  }

  return { success: mdResult.success, fileSize: mdResult.fileSize, assetsDownloaded };
}

/**
 * Download multiple conversation bundles sequentially
 * @param {Array<{conversation, markdownContent, baseName, settings}>} items
 * @param {Function} onProgress - (itemIndex, total, stepLabel) => void
 * @param {Object} signal - { cancelled: boolean }
 */
async function downloadMultipleBundles(items, onProgress, signal = {}) {
  const results = [];
  for (let i = 0; i < items.length; i++) {
    if (signal.cancelled) break;
    const { conversation, markdownContent, baseName, settings } = items[i];
    try {
      const result = await downloadConversationBundle(
        conversation, markdownContent, baseName, settings,
        (step, total, label) => { if (onProgress) onProgress(i, items.length, label); }
      );
      results.push({ baseName, ...result });
    } catch (err) {
      results.push({ baseName, success: false, error: err.message });
    }
    // Rate-limit between conversations
    if (i < items.length - 1 && !signal.cancelled) await sleep(800);
  }
  return results;
}

// ─── Helpers ───────────────────────────────────────────

/**
 * Sanitize a file path (allows forward slashes for subdirectories)
 */
function sanitizePath(path) {
  return path
    .split('/')
    .map(part => part.replace(/[\\:*?"<>|]/g, '_').replace(/\s+/g, '_').trim())
    .filter(Boolean)
    .join('/')
    .slice(0, 250);
}

function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
