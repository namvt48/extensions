/**
 * Popup Controller
 */

// ─── State ───────────────────────────────────────────
let currentTab     = null;
let currentPlatform = 'Unknown';
let settings       = {};
let cancelSignal   = { cancelled: false };

// ─── Init ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  settings = await getSettings();
  applyTheme(settings.theme);
  loadSettingsUI();

  if (settings.autoClearHistory !== 'never') {
    await autoClearHistory(parseInt(settings.autoClearHistory));
  }

  await detectCurrentTab();
  await renderHistory();
  bindEvents();
});

// ─── Tab Detection ─────────────────────────────────────
async function detectCurrentTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTab      = tab;
    currentPlatform = getPlatformFromUrl(tab?.url || '');
    updatePlatformUI(currentPlatform);
  } catch (err) {
    console.error('[ChatExporter] Tab detection error:', err);
    updatePlatformUI('Unknown');
  }
}

function getPlatformFromUrl(url) {
  if (/openai\.com|chatgpt\.com/.test(url)) return 'ChatGPT';
  if (/claude\.ai/.test(url))               return 'Claude';
  if (/gemini\.google\.com/.test(url))      return 'Gemini';
  return 'Unknown';
}

function updatePlatformUI(platform) {
  const dot             = document.getElementById('platformDot');
  const label           = document.getElementById('platformLabel');
  const btnCurrent      = document.getElementById('btnDownloadCurrent');
  const btnAll          = document.getElementById('btnDownloadAll');
  const unsupported     = document.getElementById('unsupportedView');
  const downloadSection = document.getElementById('downloadSection');

  const isSupported = platform !== 'Unknown';
  dot.className = 'platform-dot' + (isSupported ? ' active' : '');

  if (isSupported) {
    label.innerHTML = `<span class="platform-name">${platform}</span> &mdash; Ready to export`;
    downloadSection.style.display = '';
    unsupported.style.display     = 'none';
    btnCurrent.disabled = false;
    btnAll.disabled     = false;
  } else {
    label.textContent             = 'No supported platform detected';
    downloadSection.style.display = 'none';
    unsupported.style.display     = '';
    btnCurrent.disabled = true;
    btnAll.disabled     = true;
  }
}

// ─── Events ────────────────────────────────────────────
function bindEvents() {
  document.getElementById('btnDownloadCurrent').addEventListener('click', handleDownloadCurrent);
  document.getElementById('btnDownloadAll').addEventListener('click', handleDownloadAll);
  document.getElementById('btnCancel').addEventListener('click', handleCancel);
  document.getElementById('btnClearHistory').addEventListener('click', handleClearHistory);
  document.getElementById('btnSettings').addEventListener('click', toggleSettings);
  document.getElementById('btnTheme').addEventListener('click', toggleTheme);

  document.getElementById('toggleMetadata').addEventListener('change', saveSettingChange);
  document.getElementById('selectFilename').addEventListener('change', saveSettingChange);
  document.getElementById('selectImage').addEventListener('change', saveSettingChange);
  document.getElementById('selectTheme').addEventListener('change', onThemeChange);
  document.getElementById('selectAutoClear').addEventListener('change', saveSettingChange);
  document.getElementById('toggleSound').addEventListener('change', saveSettingChange);
}

// ─── Download Current Chat ─────────────────────────────
async function handleDownloadCurrent() {
  setDownloadingState(true);
  showProgress('Extracting conversation...', 0, 1);

  try {
    const conversation = await extractFromTab(currentTab);

    if (!conversation || !conversation.messages?.length) {
      throw new Error('No conversation content found. Make sure a chat is open.');
    }

    const imageCount = (conversation.images || []).length;
    const fileCount  = (conversation.files  || []).length;
    const hasAssets  = imageCount > 0 || fileCount > 0;

    showProgress('Generating Markdown...', 0.3, 1);
    const content  = generateMarkdown(conversation, settings);
    const baseName = generateFilename(conversation.title, conversation.createdAt, settings.filenameFormat)
      .replace(/\.md$/, '');

    if (hasAssets) {
      showToast(`Found ${imageCount} image(s), ${fileCount} file(s) — downloading...`, 'info');
    }

    showProgress('Downloading...', 0.5, 1);

    const totalAssets = imageCount + fileCount + 1;
    const result = await downloadConversationBundle(
      conversation, content, baseName, settings,
      (step, total, label) => {
        showProgress(label || 'Downloading...', step / total, total);
      }
    );

    showProgress('Done!', 1, 1);

    const sizeLabel = result.assetsDownloaded > 0
      ? `${result.fileSize} + ${result.assetsDownloaded} asset(s)`
      : result.fileSize;

    await addHistoryEntry({
      title:    conversation.title,
      platform: conversation.platform,
      fileSize: sizeLabel,
      type:     'current',
      status:   'success'
    });

    showToast(
      hasAssets
        ? `Downloaded: ${baseName}.md + ${result.assetsDownloaded} asset(s)`
        : `Downloaded: ${baseName}.md`,
      'success'
    );
    await renderHistory();

  } catch (err) {
    console.error('[ChatExporter]', err);
    await addHistoryEntry({
      title: 'Export failed', platform: currentPlatform, fileSize: '—', type: 'current', status: 'failed'
    });
    showToast('Export failed: ' + err.message, 'error');
    await renderHistory();
  } finally {
    setDownloadingState(false);
    hideProgress();
  }
}

// ─── Download All Conversations ────────────────────────
async function handleDownloadAll() {
  setDownloadingState(true);
  cancelSignal = { cancelled: false };
  showProgress('Loading conversation list...', 0, 1);

  let helperTab = null;

  try {
    // 1. Get conversation list from the sidebar of the current tab
    const list = await getConversationListFromTab(currentTab);

    if (!list?.length) {
      throw new Error('No conversations found in sidebar. Scroll the sidebar to load all conversations first.');
    }

    showToast(`Found ${list.length} conversation(s). Starting download...`, 'info');

    const bundles  = [];
    const failed   = [];

    // 2. Process each conversation one by one
    for (let i = 0; i < list.length; i++) {
      if (cancelSignal.cancelled) break;

      const item = list[i];
      updateProgressLabel(`[${i + 1}/${list.length}] Loading: ${item.title}`);
      showProgress(`Loading ${i + 1}/${list.length}...`, i / list.length, list.length);

      try {
        // Open the conversation in a background tab (doesn't affect user's current view)
        helperTab = await createBackgroundTab(item.url);

        // Wait for tab to finish loading
        await waitForTabLoad(helperTab.id, 20000);

        // Then wait for conversation content to actually render (SPA async fetch)
        const ready = await waitForConversationReady(helperTab.id, 15000);
        if (!ready) {
          console.warn('[ChatExporter] Timeout waiting for content:', item.title);
        }

        // Extract conversation data
        const conv = await extractFromTab(helperTab);

        // Close the helper tab immediately after extraction
        await closeTab(helperTab.id);
        helperTab = null;

        if (!conv?.messages?.length) {
          failed.push(item.title);
          continue;
        }

        const content  = generateMarkdown(conv, settings);
        const baseName = generateFilename(conv.title, conv.createdAt, settings.filenameFormat)
          .replace(/\.md$/, '');

        bundles.push({ conversation: conv, markdownContent: content, baseName, settings });

      } catch (err) {
        console.warn('[ChatExporter] Failed to process:', item.title, err.message);
        failed.push(item.title);
        if (helperTab) {
          await closeTab(helperTab.id).catch(() => {});
          helperTab = null;
        }
      }

      // Polite delay between conversations (avoid rate limiting)
      if (i < list.length - 1 && !cancelSignal.cancelled) {
        await sleep(1200);
      }
    }

    if (cancelSignal.cancelled) {
      showToast('Download cancelled.', 'info');
      return;
    }

    if (!bundles.length) {
      throw new Error('Could not extract any conversations.' + (failed.length ? ` (${failed.length} failed)` : ''));
    }

    // 3. Download all collected bundles
    showProgress('Downloading files...', 0, bundles.length);
    showToast(`Downloading ${bundles.length} conversation(s)...`, 'info');

    const results = await downloadMultipleBundles(
      bundles,
      (itemIdx, total, label) => {
        showProgress(label || `Downloading ${itemIdx + 1}/${total}...`, itemIdx / total, total);
        document.getElementById('progressStats').textContent = `${itemIdx + 1}/${total}`;
      },
      cancelSignal
    );

    const successCount = results.filter(r => r.success).length;
    const totalAssets  = results.reduce((s, r) => s + (r.assetsDownloaded || 0), 0);

    // Save history entries
    for (const bundle of bundles) {
      await addHistoryEntry({
        title:    bundle.conversation.title,
        platform: bundle.conversation.platform,
        fileSize: '—',
        type:     'all',
        status:   'success'
      });
    }

    const msg = totalAssets > 0
      ? `Downloaded ${successCount}/${bundles.length} files + ${totalAssets} asset(s)!`
      : `Downloaded ${successCount}/${bundles.length} files!`;

    if (failed.length) showToast(`${failed.length} conversation(s) skipped due to errors.`, 'info');
    showToast(msg, 'success');
    await renderHistory();

  } catch (err) {
    console.error('[ChatExporter]', err);
    showToast('Export failed: ' + err.message, 'error');
  } finally {
    if (helperTab) await closeTab(helperTab.id).catch(() => {});
    setDownloadingState(false);
    hideProgress();
  }
}

// ─── Tab helpers ───────────────────────────────────────

/**
 * Create a new background tab (not activated)
 */
function createBackgroundTab(url) {
  return new Promise((resolve, reject) => {
    chrome.tabs.create({ url, active: false }, (tab) => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else resolve(tab);
    });
  });
}

/**
 * Wait until a tab's status becomes 'complete'
 */
function waitForTabLoad(tabId, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      resolve(); // resolve anyway, let content check handle it
    }, timeoutMs);

    function listener(updatedTabId, info) {
      if (updatedTabId === tabId && info.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }

    // Check immediately in case tab already loaded
    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError) { clearTimeout(timer); reject(new Error(chrome.runtime.lastError.message)); return; }
      if (tab.status === 'complete') { clearTimeout(timer); resolve(); return; }
      chrome.tabs.onUpdated.addListener(listener);
    });
  });
}

/**
 * Poll until the conversation content is rendered in the tab (SPA async render)
 * Retries every 500ms up to timeoutMs.
 */
async function waitForConversationReady(tabId, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          if (typeof window.__chatExporter === 'undefined') return false;
          return window.__chatExporter.isConversationReady();
        }
      });
      if (results?.[0]?.result === true) return true;
    } catch {
      // tab may still be loading, keep trying
    }
    await sleep(500);
  }
  return false;
}

/**
 * Close a tab safely
 */
function closeTab(tabId) {
  return new Promise((resolve) => {
    chrome.tabs.remove(tabId, () => {
      if (chrome.runtime.lastError) console.warn('[ChatExporter] closeTab:', chrome.runtime.lastError.message);
      resolve();
    });
  });
}

// ─── Content Script Communication ─────────────────────

async function extractFromTab(tab) {
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      if (typeof window.__chatExporter !== 'undefined') {
        return window.__chatExporter.extractConversation();
      }
      return null;
    }
  });
  return results?.[0]?.result || null;
}

async function getConversationListFromTab(tab) {
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      if (typeof window.__chatExporter !== 'undefined') {
        return window.__chatExporter.extractConversationList();
      }
      return [];
    }
  });
  return results?.[0]?.result || [];
}

// ─── UI State Helpers ──────────────────────────────────

function setDownloadingState(isDownloading) {
  document.getElementById('btnDownloadCurrent').disabled = isDownloading;
  document.getElementById('btnDownloadAll').disabled     = isDownloading;
}

function showProgress(label, fraction, total) {
  const section = document.getElementById('progressSection');
  section.classList.add('active');
  document.getElementById('progressLabel').textContent      = label;
  document.getElementById('progressBar').style.width        = Math.round(Math.min(fraction, 1) * 100) + '%';
  if (total > 1) {
    document.getElementById('progressStats').textContent = Math.round(fraction * total) + '/' + total;
  }
}

function updateProgressLabel(label) {
  document.getElementById('progressLabel').textContent = label;
}

function hideProgress() {
  setTimeout(() => {
    document.getElementById('progressSection').classList.remove('active');
    document.getElementById('progressBar').style.width   = '0%';
    document.getElementById('progressStats').textContent = '';
  }, 1000);
}

function handleCancel() {
  cancelSignal.cancelled = true;
  updateProgressLabel('Cancelling...');
}

// ─── History ───────────────────────────────────────────

async function renderHistory() {
  const history = await getHistory();
  const list    = document.getElementById('historyList');
  const empty   = document.getElementById('historyEmpty');

  Array.from(list.querySelectorAll('.history-item')).forEach(el => el.remove());

  if (!history.length) { empty.style.display = ''; return; }
  empty.style.display = 'none';

  history.slice(0, 30).forEach(entry => list.appendChild(createHistoryItem(entry)));
}

function createHistoryItem(entry) {
  const div = document.createElement('div');
  div.className  = 'history-item';
  div.dataset.id = entry.id;

  const platformIcon = { ChatGPT: '🤖', Claude: '🔮', Gemini: '✨' }[entry.platform] || '💬';
  const date         = formatRelativeDate(entry.downloadedAt);

  div.innerHTML = `
    <span class="history-item-icon">${platformIcon}</span>
    <div class="history-item-info">
      <div class="history-item-title" title="${escapeHtml(entry.title)}">${escapeHtml(entry.title)}</div>
      <div class="history-item-meta">
        <span>${entry.platform}</span>
        <span>•</span>
        <span>${date}</span>
        <span>•</span>
        <span>${entry.fileSize}</span>
        <span class="history-item-badge ${entry.status}">${entry.status}</span>
      </div>
    </div>
    <button class="btn-delete-history" data-id="${entry.id}" title="Remove" aria-label="Remove">✕</button>
  `;

  div.querySelector('.btn-delete-history').addEventListener('click', async (e) => {
    e.stopPropagation();
    await removeHistoryEntry(entry.id);
    await renderHistory();
  });

  return div;
}

async function handleClearHistory() {
  if (confirm('Clear all download history?')) {
    await clearHistory();
    await renderHistory();
    showToast('History cleared.', 'info');
  }
}

// ─── Settings Panel ────────────────────────────────────

function toggleSettings() {
  const panel           = document.getElementById('settingsPanel');
  const historySection  = document.getElementById('historySection');
  const downloadSection = document.getElementById('downloadSection');
  const unsupported     = document.getElementById('unsupportedView');
  const isOpen = panel.classList.contains('active');

  if (isOpen) {
    panel.classList.remove('active');
    historySection.style.display = '';
    if (currentPlatform !== 'Unknown') {
      downloadSection.style.display = '';
      unsupported.style.display     = 'none';
    } else {
      downloadSection.style.display = 'none';
      unsupported.style.display     = '';
    }
  } else {
    panel.classList.add('active');
    downloadSection.style.display = 'none';
    unsupported.style.display     = 'none';
    historySection.style.display  = 'none';
  }
}

function loadSettingsUI() {
  document.getElementById('toggleMetadata').checked  = settings.includeMetadata !== false;
  document.getElementById('selectFilename').value    = settings.filenameFormat  || 'timestamp_title';
  document.getElementById('selectImage').value       = settings.imageHandling   || 'link';
  document.getElementById('selectTheme').value       = settings.theme           || 'auto';
  document.getElementById('selectAutoClear').value   = settings.autoClearHistory || 'never';
  document.getElementById('toggleSound').checked     = settings.notificationSound !== false;
}

async function saveSettingChange() {
  settings = {
    includeMetadata:  document.getElementById('toggleMetadata').checked,
    filenameFormat:   document.getElementById('selectFilename').value,
    imageHandling:    document.getElementById('selectImage').value,
    theme:            document.getElementById('selectTheme').value,
    autoClearHistory: document.getElementById('selectAutoClear').value,
    notificationSound: document.getElementById('toggleSound').checked
  };
  await saveSettings(settings);
}

async function onThemeChange() {
  applyTheme(document.getElementById('selectTheme').value);
  await saveSettingChange();
}

// ─── Theme ─────────────────────────────────────────────

function applyTheme(theme) {
  const root    = document.documentElement;
  const btnTheme = document.getElementById('btnTheme');
  if (theme === 'dark') {
    root.setAttribute('data-theme', 'dark');
    btnTheme.textContent = '☀️';
  } else if (theme === 'light') {
    root.setAttribute('data-theme', 'light');
    btnTheme.textContent = '🌙';
  } else {
    root.removeAttribute('data-theme');
    btnTheme.textContent = '🌙';
  }
}

async function toggleTheme() {
  const next = (settings.theme || 'auto') === 'dark' ? 'light' : 'dark';
  settings.theme = next;
  applyTheme(next);
  await saveSettings({ theme: next });
  document.getElementById('selectTheme').value = next;
}

// ─── Toast Notifications ───────────────────────────────

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast     = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  if (settings.notificationSound && type !== 'info') playNotificationSound(type);
  setTimeout(() => toast.remove(), 3000);
}

function playNotificationSound(type) {
  try {
    const ctx  = new (window.AudioContext || window.webkitAudioContext)();
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = type === 'success' ? 880 : 220;
    gain.gain.value = 0.1;
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  } catch { /* ignore */ }
}

// ─── Utility ───────────────────────────────────────────

function formatRelativeDate(isoStr) {
  try {
    const diff = Date.now() - new Date(isoStr).getTime();
    const mins = Math.floor(diff / 60000);
    const hrs  = Math.floor(mins / 60);
    const days = Math.floor(hrs  / 24);
    if (mins < 1)  return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    if (hrs < 24)  return `${hrs}h ago`;
    if (days < 7)  return `${days}d ago`;
    return new Date(isoStr).toLocaleDateString('vi-VN');
  } catch { return isoStr; }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// sleep() is defined in download.js (loaded before this script)
