import { MSG, STATUS } from '../utils/constants.js';

const $ = (id) => document.getElementById(id);
const THEME_PREF_KEY = 'themePreference';
const THEME_RESOLVED_KEY = 'themeResolved';
let settingsCache = null;
const popupState = {
  showStarredOnly: false,
};

async function init() {
  // 1. Bind events FIRST — buttons must always work
  bindEvents();

  // 2. Theme (safe fallback if SW not ready)
  const theme = await loadThemeSafe();
  applyTheme(theme);

  // 3. Load data (gracefully handles SW not ready)
  await Promise.allSettled([
    loadStatus(),
    loadRecentWhiteboards(),
  ]);
}

// ── Theme ──────────────────────────────────────────────────────────────
function resolveThemePreference(pref) {
  if (pref === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return pref === 'dark' ? 'dark' : 'light';
}

function loadThemeLocal() {
  const pref = localStorage.getItem(THEME_PREF_KEY);
  if (pref === 'light' || pref === 'dark') return pref;
  if (pref === 'system') return resolveThemePreference(pref);

  const resolved = localStorage.getItem(THEME_RESOLVED_KEY);
  if (resolved === 'light' || resolved === 'dark') return resolved;

  return resolveThemePreference('system');
}

async function loadThemeSafe() {
  const settings = await sendMsg(MSG.GET_SETTINGS);
  if (settings) {
    settingsCache = settings;
    localStorage.setItem(THEME_PREF_KEY, settings.theme || 'system');
    return resolveThemePreference(settings.theme || 'system');
  }
  return loadThemeLocal();
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  $('btnTheme').textContent = theme === 'dark' ? '☀️' : '🌙';
  $('btnTheme').dataset.theme = theme;
  localStorage.setItem(THEME_RESOLVED_KEY, theme);
}

async function saveThemePreference(pref) {
  localStorage.setItem(THEME_PREF_KEY, pref);
  applyTheme(resolveThemePreference(pref));

  const currentSettings = settingsCache || await sendMsg(MSG.GET_SETTINGS);
  if (!currentSettings) return false;

  const savedSettings = await sendMsg(MSG.SAVE_SETTINGS, {
    ...currentSettings,
    theme: pref,
  });

  if (!savedSettings) return false;

  settingsCache = savedSettings;
  localStorage.setItem(THEME_PREF_KEY, savedSettings.theme || pref);
  applyTheme(resolveThemePreference(savedSettings.theme || pref));
  return true;
}

// ── Status ─────────────────────────────────────────────────────────────
async function loadStatus() {
  const settings = await sendMsg(MSG.GET_SETTINGS, {}, 3000);
  if (!settings) {
    // SW not ready yet
    setStatus('cloud', 'offline', 'Cloud: Loading...');
    setStatus('obsidian', 'offline', 'Obsidian: Off');
    setStatus('ai', 'offline', 'AI: Loading...');
    return;
  }

  settingsCache = settings;

  const user = await sendMsg(MSG.GET_USER, {}, 3000);

  // Cloud
  if (settings.firebaseConfig && user) {
    setStatus('cloud', 'online', `Cloud: ${user.email?.split('@')[0] || 'Signed in'}`);
  } else if (settings.firebaseConfig) {
    setStatus('cloud', 'offline', 'Cloud: Sign in (email)');
  } else {
    setStatus('cloud', 'offline', 'Cloud: Not set');
  }

  // Obsidian — test connection without blocking (fire & forget)
  if (settings.obsidianEnabled && settings.obsidianToken) {
    setStatus('obsidian', 'syncing', 'Obsidian: Checking...');
    sendMsg(MSG.TEST_OBSIDIAN, {
      token: settings.obsidianToken,
      port: settings.obsidianPort || 27123,
    }, 3000).then((result) => {
      if (result?.connected) {
        setStatus('obsidian', 'online', 'Obsidian: One-way ready');
      } else {
        setStatus('obsidian', 'error', 'Obsidian: Error');
      }
    });
  } else {
    setStatus('obsidian', 'offline', 'Obsidian: Off');
  }

  // AI provider
  const provider = settings.aiProvider || 'claude';
  if (provider === 'gemini') {
    if (settings.geminiApiKey) {
      setStatus('ai', 'online', 'AI: Gemini');
    } else {
      setStatus('ai', 'error', 'AI: Gemini (no key)');
    }
  } else if (provider === 'deepseek') {
    if (settings.deepseekApiKey) {
      setStatus('ai', 'online', 'AI: DeepSeek');
    } else {
      setStatus('ai', 'error', 'AI: DeepSeek (no key)');
    }
  } else {
    if (settings.claudeApiKey) {
      setStatus('ai', 'online', 'AI: Claude');
    } else {
      setStatus('ai', 'error', 'AI: Claude (no key)');
    }
  }
}

function setStatus(key, dotClass, text) {
  const dot = $(`${key}Dot`);
  const label = $(`${key}Status`);
  if (dot) dot.className = `status-dot ${dotClass}`;
  if (label) label.textContent = text;
}

// ── Recent Whiteboards ─────────────────────────────────────────────────
async function loadRecentWhiteboards() {
  const list = $('recentList');
  if (!list) return;

  const whiteboards = await sendMsg(MSG.LIST_WHITEBOARDS, {}, 5000);

  if (!whiteboards) {
    // SW not ready
    list.innerHTML = '<div class="recent-empty">Starting up...<br>Try refreshing in a moment.</div>';
    return;
  }

  const filteredWhiteboards = popupState.showStarredOnly
    ? whiteboards.filter((wb) => wb.starred)
    : whiteboards;

  $('btnStarred')?.classList.toggle('is-active', popupState.showStarredOnly);
  $('btnStarred').textContent = popupState.showStarredOnly ? '⭐ Starred Only' : '⭐ Starred';

  if (!filteredWhiteboards.length) {
    list.innerHTML = popupState.showStarredOnly
      ? '<div class="recent-empty">No starred whiteboards yet.</div>'
      : '<div class="recent-empty">No whiteboards yet.<br>Create your first one!</div>';
    return;
  }

  list.innerHTML = '';
  filteredWhiteboards.slice(0, 6).forEach((wb) => {
    const item = document.createElement('button');
    item.className = 'recent-item';
    const date = formatRelativeTime(wb.updatedAt);
    const ideas = (wb.processedData?.categories || []).reduce(
      (s, c) => s + (c.ideas?.length || 0),
      0
    );
    item.innerHTML = `
      <span class="recent-item-icon">${wb.starred ? '⭐' : '💡'}</span>
      <div class="recent-item-info">
        <div class="recent-item-title">${escHtml(wb.title || 'Untitled')}</div>
        <div class="recent-item-meta">${date}${ideas ? ` · ${ideas} ideas` : ''}</div>
      </div>
      <span class="recent-item-chevron">›</span>
    `;
    item.addEventListener('click', () => openWhiteboard(wb.id));
    list.appendChild(item);
  });
}

// ── Navigation ─────────────────────────────────────────────────────────
function openWhiteboard(id) {
  chrome.tabs.create({ url: editorUrl(`?wb=${encodeURIComponent(id)}`) });
  window.close();
}

function openEditor() {
  chrome.tabs.create({ url: editorUrl() });
  window.close();
}

function createNewWhiteboard() {
  chrome.tabs.create({ url: editorUrl('?new=1') });
  window.close();
}

function editorUrl(params = '') {
  return chrome.runtime.getURL('src/editor/editor.html') + params;
}

function queryTabs(queryInfo) {
  return new Promise((resolve, reject) => {
    chrome.tabs.query(queryInfo, (tabs) => {
      const err = chrome.runtime.lastError;
      if (err) {
        reject(new Error(err.message));
        return;
      }
      resolve(tabs || []);
    });
  });
}

async function createCapturedWhiteboard({ title, rawIdeas }) {
  const now = new Date().toISOString();
  const id = `wb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const whiteboard = {
    id,
    title: title || 'Untitled',
    rawIdeas: rawIdeas || '',
    normalizedText: '',
    processedData: null,
    starred: false,
    status: STATUS.DRAFT,
    createdAt: now,
    updatedAt: now,
  };

  const saved = await sendMsg(MSG.SAVE_WHITEBOARD, whiteboard, 5000);
  if (!saved) {
    throw new Error('Could not save the captured whiteboard yet.');
  }

  chrome.tabs.create({ url: editorUrl(`?wb=${encodeURIComponent(id)}`) });
  window.close();
}

async function captureCurrentWindow() {
  try {
    const tabs = await queryTabs({ currentWindow: true });
    const captureTabs = tabs.filter((tab) => tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('chrome-extension://'));

    if (!captureTabs.length) {
      showToast('No normal webpage tabs found in this window.', 'warning');
      return;
    }

    const rawIdeas = [
      'Window tab capture',
      '',
      'Tabs in this browser window:',
      ...captureTabs.map((tab, index) => `- ${index + 1}. ${tab.title || 'Untitled'}${tab.pinned ? ' [Pinned]' : ''}\n  URL: ${tab.url}`),
      '',
      'Questions:',
      '- which tabs matter now',
      '- which tabs should become tasks',
      '- which tabs should be closed or kept',
      '- what themes connect these tabs',
    ].join('\n');

    await createCapturedWhiteboard({
      title: `Window Capture - ${captureTabs.length} tabs`,
      rawIdeas,
    });
  } catch (err) {
    showToast(`Window capture failed: ${err.message || err}`, 'error');
  }
}

async function createTodayBoard() {
  const now = new Date();
  const dateLabel = now.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const id = `wb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const rawIdeas = `Today board

- top 3 outcomes for today
- urgent vs important
- blockers
- quick wins
- follow-up later this week
- things to avoid or defer

Loose notes:
- deep work
- admin tasks
- meetings
- context switching
- open loops`;

  const whiteboard = {
    id,
    title: `Today - ${dateLabel}`,
    rawIdeas,
    normalizedText: '',
    processedData: null,
    starred: false,
    status: STATUS.DRAFT,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  const saved = await sendMsg(MSG.SAVE_WHITEBOARD, whiteboard, 5000);
  if (!saved) {
    showToast('Could not create the today board yet.', 'warning');
    return;
  }

  chrome.tabs.create({ url: editorUrl(`?wb=${encodeURIComponent(id)}`) });
  window.close();
}

async function exportWeeklyReview() {
  const result = await sendMsg(MSG.EXPORT_WEEKLY_REVIEW, { days: 7 }, 5000);
  if (!result) {
    showToast('Could not export weekly review yet.', 'warning');
    return;
  }

  const blob = new Blob([result.content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = result.filename || 'weekly-review.md';
  link.click();
  URL.revokeObjectURL(url);
  showToast('Weekly review exported.', 'success');
}

// ── Events ─────────────────────────────────────────────────────────────
function bindEvents() {
  $('btnNewWhiteboard').addEventListener('click', createNewWhiteboard);
  $('btnTodayBoard').addEventListener('click', () => {
    createTodayBoard().catch((err) => showToast(String(err), 'error'));
  });
  $('btnOpenEditor').addEventListener('click', openEditor);
  $('btnWeeklyReview').addEventListener('click', () => {
    exportWeeklyReview().catch((err) => showToast(String(err), 'error'));
  });
  $('btnCaptureWindow').addEventListener('click', () => {
    captureCurrentWindow().catch((err) => showToast(String(err), 'error'));
  });
  $('btnStarred').addEventListener('click', async () => {
    popupState.showStarredOnly = !popupState.showStarredOnly;
    await loadRecentWhiteboards();
  });

  $('btnSettings').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
    window.close();
  });

  $('btnTheme').addEventListener('click', () => {
    const current = $('btnTheme').dataset.theme || loadThemeLocal();
    const next = current === 'dark' ? 'light' : 'dark';
    saveThemePreference(next)
      .then((saved) => {
        if (!saved) {
          showToast('Theme applied locally. Open Settings to save it.', 'warning');
        }
      })
      .catch(() => {
        applyTheme(next);
        showToast('Theme applied locally. Open Settings to save it.', 'warning');
      });
  });

  $('btnRefresh').addEventListener('click', async () => {
    $('recentList').innerHTML = `
      <div class="recent-loading">
        <div class="spinner spinner-sm"></div>
        <span>Loading...</span>
      </div>
    `;
    await loadRecentWhiteboards();
  });

  $('btnSync').addEventListener('click', async () => {
    const settings = settingsCache || await sendMsg(MSG.GET_SETTINGS);
    const user = await sendMsg(MSG.GET_USER);

    if (!settings?.firebaseConfig) {
      showToast('Configure Firebase in Settings first', 'warning');
      return;
    }
    if (!user) {
      showToast('Sign in with email in Settings first', 'warning');
      return;
    }

    showToast('Syncing...', 'info');
    const wbs = await sendMsg(MSG.LIST_WHITEBOARDS);
    if (!wbs?.length) {
      showToast('Nothing to sync', 'info');
      return;
    }

    let ok = 0;
    let fail = 0;
    for (const wb of wbs) {
      const result = await sendMsg(MSG.SYNC_FIREBASE, { whiteboardId: wb.id });
      if (result !== null) ok++;
      else fail++;
    }

    if (fail === 0) showToast(`Synced ${ok} whiteboards ☁️`, 'success');
    else if (ok === 0) showToast('Sync failed. Check Firebase settings.', 'error');
    else showToast(`Synced ${ok}, failed ${fail}`, 'warning');
  });
}

// ── Helpers ────────────────────────────────────────────────────────────
function formatRelativeTime(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

function escHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

/**
 * Always resolves (never throws). Returns null when SW is not ready.
 */
function sendMsg(type, payload = {}, timeoutMs = 5000) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const timeoutId = setTimeout(() => finish(null), timeoutMs);

    try {
      chrome.runtime.sendMessage({ type, payload }, (response) => {
        clearTimeout(timeoutId);
        if (chrome.runtime.lastError) {
          finish(null);
          return;
        }
        finish(response?.success ? response.data : null);
      });
    } catch {
      clearTimeout(timeoutId);
      finish(null);
    }
  });
}

function showToast(message, type = 'info') {
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type] || ''}</span><span>${escHtml(message)}</span>`;
  $('toastContainer').appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// ── Start ──────────────────────────────────────────────────────────────
init().catch((err) => {
  console.error('[popup] init error:', err);
  // Popup still works — events are already bound
});
