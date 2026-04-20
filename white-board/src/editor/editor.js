import { MSG, STATUS, STORES, AI_SYSTEM_PROMPT, AI_NORMALIZE_PROMPT, COLORS } from '../utils/constants.js';
import { MindmapRenderer } from '../visualization/mindmapRenderer.js';
import { buildMindmapData } from '../utils/mindmapGenerator.js';
import { storage } from '../utils/storage.js';

const THEME_PREF_KEY = 'themePreference';
const THEME_RESOLVED_KEY = 'themeResolved';
const HISTORY_LIMIT = 25;

// ── State ──────────────────────────────────────────────────────────────
const state = {
  currentWhiteboard: null,
  processedData: null,
  normalizedText: '',
  mindmapRenderer: null,
  autoSaveTimer: null,
  isDirty: false,
  theme: 'light',
  swReady: false,
  autoSaveDelay: 30000,
  pendingWhiteboardId: null,
  settings: null,
  isModalOpen: false,
  modalRequestId: 0,
  outputSearch: '',
  outputPriority: 'all',
  selectedHistorySnapshotId: null,
  viewPersistTimer: null,
  outputEditMode: false,
  draggedIdea: null,
  mindmapColorMode: 'category',
};

// ── DOM refs ───────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const els = {
  rawIdeas: $('rawIdeas'),
  wbTitle: $('wbTitle'),
  wordCount: $('wordCount'),
  btnProcess: $('btnProcess'),
  btnCopyPrompt: $('btnCopyPrompt'),
  btnPasteJson: $('btnPasteJson'),
  btnProcessSelection: $('btnProcessSelection'),
  btnNormalizeSelection: $('btnNormalizeSelection'),
  btnPasteClipboardRaw: $('btnPasteClipboardRaw'),
  btnNormalizeText: $('btnNormalizeText'),
  btnCopyNormalizePrompt: $('btnCopyNormalizePrompt'),
  btnPasteNormalize: $('btnPasteNormalize'),
  btnCopyNormalized: $('btnCopyNormalized'),
  processIcon: $('processIcon'),
  processText: $('processText'),
  processingBar: $('processingBar'),
  processingLabel: $('processingLabel'),
  organizedOutput: $('organizedOutput'),
  emptyState: $('emptyState'),
  outputContent: $('outputContent'),
  outputSearch: $('outputSearch'),
  outputPriorityFilter: $('outputPriorityFilter'),
  outputResultCount: $('outputResultCount'),
  btnEditOutput: $('btnEditOutput'),
  btnCopyOutput: $('btnCopyOutput'),
  btnSyncObsidian: $('btnSyncObsidian'),
  btnClear: $('btnClear'),
  btnNew: $('btnNew'),
  btnOpen: $('btnOpen'),
  btnHistory: $('btnHistory'),
  btnStar: $('btnStar'),
  btnExport: $('btnExport'),
  exportMenu: $('exportMenu'),
  btnSync: $('btnSync'),
  btnSettings: $('btnSettings'),
  btnTheme: $('btnTheme'),
  syncDot: $('syncDot'),
  syncText: $('syncText'),
  mindmapContainer: $('mindmapContainer'),
  mindmapEmpty: $('mindmapEmpty'),
  nodeDetail: $('nodeDetail'),
  nodeDetailTitle: $('nodeDetailTitle'),
  nodeDetailBody: $('nodeDetailBody'),
  nodeDetailTags: $('nodeDetailTags'),
  nodeDetailSteps: $('nodeDetailSteps'),
  btnFitScreen: $('btnFitScreen'),
  btnZoomIn: $('btnZoomIn'),
  btnZoomOut: $('btnZoomOut'),
  zoomDisplay: $('zoomDisplay'),
  mindmapColorMode: $('mindmapColorMode'),
  mindmapOverview: $('mindmapOverview'),
  btnExportSVG: $('btnExportSVG'),
  btnExportPNG: $('btnExportPNG'),
  modalOpen: $('modalOpen'),
  btnCloseModal: $('btnCloseModal'),
  wbList: $('wbList'),
  modalPasteJson: $('modalPasteJson'),
  btnClosePasteJson: $('btnClosePasteJson'),
  btnCancelPasteJson: $('btnCancelPasteJson'),
  btnApplyPasteJson: $('btnApplyPasteJson'),
  btnPasteFromClipboard: $('btnPasteFromClipboard'),
  pasteJsonInput: $('pasteJsonInput'),
  pasteJsonError: $('pasteJsonError'),
  normalizedOutput: $('normalizedOutput'),
  normalizedEmpty: $('normalizedEmpty'),
  normalizedContent: $('normalizedContent'),
  normalizeDiffSection: $('normalizeDiffSection'),
  normalizeDiffContent: $('normalizeDiffContent'),
  modalPasteNormalize: $('modalPasteNormalize'),
  btnClosePasteNormalize: $('btnClosePasteNormalize'),
  btnCancelPasteNormalize: $('btnCancelPasteNormalize'),
  btnApplyPasteNormalize: $('btnApplyPasteNormalize'),
  btnPasteNormalizeClipboard: $('btnPasteNormalizeClipboard'),
  pasteNormalizeInput: $('pasteNormalizeInput'),
  pasteNormalizeError: $('pasteNormalizeError'),
  modalHistory: $('modalHistory'),
  btnCloseHistory: $('btnCloseHistory'),
  btnCloseHistoryFooter: $('btnCloseHistoryFooter'),
  historyList: $('historyList'),
  historyPreview: $('historyPreview'),
  toastContainer: $('toastContainer'),
  insightsContainer: $('insightsContainer'),
  actionsContainer: $('actionsContainer'),
  btnCloseDetail: $('btnCloseDetail'),
};

// ── Init ───────────────────────────────────────────────────────────────
async function init() {
  // 1. Bind events FIRST — buttons must work immediately
  bindEvents();
  updateWordCount();
  updateSelectionStatus();

  // 2. Theme from localStorage (no SW needed)
  applyTheme(loadThemeLocal());

  // 3. Load whiteboard data immediately without blocking on SW
  await loadCurrentWhiteboard();

  // 4. Connect to SW in background (non-blocking)
  connectSW();
}

/** Read theme from localStorage — no SW round-trip needed */
function loadThemeLocal() {
  const pref = localStorage.getItem(THEME_PREF_KEY);
  if (pref === 'light' || pref === 'dark') return pref;
  if (pref === 'system') return resolveThemePreference(pref);

  const resolved = localStorage.getItem(THEME_RESOLVED_KEY);
  if (resolved === 'dark' || resolved === 'light') return resolved;

  return resolveThemePreference('system');
}

/**
 * Non-blocking SW connection.
 * Retries quietly in background, updates state.swReady when ready,
 * and handles "Extension context invalidated" gracefully.
 */
function connectSW() {
  let attempts = 0;
  const MAX = 20;      // max 20 × 300ms = 6s total
  const DELAY = 300;

  const tryConnect = async () => {
    // Extension context was invalidated (extension reloaded)
    if (!chrome?.runtime?.id) {
      showBanner('Extension was updated. <a href="" onclick="location.reload();return false">Reload page</a>', 'warning');
      return;
    }

    const result = await sendMsg(MSG.GET_SETTINGS);

    if (result !== null) {
      // SW is ready
      state.swReady = true;
      state.settings = result;
      state.autoSaveDelay = normalizeAutoSaveInterval(result.autoSaveInterval);
      updateSyncStatus('saved');

      // Sync theme from settings
      syncThemeFromSettings(result.theme || 'system');

      // Re-evaluate process button now that SW is ready
      updateWordCount();

      // If we didn't have data yet (SW wasn't ready during loadCurrentWhiteboard), retry loading it
      if (!state.currentWhiteboard?.rawIdeas && !state.currentWhiteboard?.processedData) {
        const targetId = state.pendingWhiteboardId || localStorage.getItem('lastWhiteboardId');
        if (targetId) {
          const wb = await sendMsg(MSG.LOAD_WHITEBOARD, { id: targetId });
          if (wb) loadWhiteboard(wb);
        }
      }

      if (state.isDirty) {
        autoSave().catch((err) => console.warn('[editor] autosave retry failed:', err));
      }
      return; // Done
    }

    attempts++;
    if (attempts < MAX) {
      setTimeout(tryConnect, DELAY);
    } else {
      // SW never responded — show subtle warning, not a blocker
      updateSyncStatus('offline');
      showToast('⚠️ Could not reach background service. Try reloading the extension.', 'warning', 8000);
    }
  };

  setTimeout(tryConnect, 100); // small initial delay so page renders first
}

// ── Theme ──────────────────────────────────────────────────────────────
function resolveThemePreference(pref) {
  if (pref === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return pref === 'dark' ? 'dark' : 'light';
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  els.btnTheme.textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem(THEME_RESOLVED_KEY, theme);
}

function syncThemeFromSettings(pref) {
  localStorage.setItem(THEME_PREF_KEY, pref);
  applyTheme(resolveThemePreference(pref));
}

function normalizeAutoSaveInterval(value) {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 30000;
}

async function saveThemePreference(pref) {
  localStorage.setItem(THEME_PREF_KEY, pref);
  applyTheme(resolveThemePreference(pref));

  const currentSettings = state.settings || await sendMsg(MSG.GET_SETTINGS);
  if (!currentSettings) return false;

  const savedSettings = await sendMsg(MSG.SAVE_SETTINGS, {
    ...currentSettings,
    theme: pref,
  });

  if (!savedSettings) return false;

  state.settings = savedSettings;
  state.autoSaveDelay = normalizeAutoSaveInterval(savedSettings.autoSaveInterval);
  syncThemeFromSettings(savedSettings.theme || pref);
  return true;
}

async function toggleTheme() {
  const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
  const saved = await saveThemePreference(nextTheme);
  if (!saved) {
    showToast('Theme applied locally. Open Settings to save it.', 'warning');
  }
}

// ── Banner (persistent, not auto-dismiss) ──────────────────────────────
function showBanner(htmlMsg, type = 'warning') {
  const existing = document.getElementById('appBanner');
  if (existing) existing.remove();

  const banner = document.createElement('div');
  banner.id = 'appBanner';
  banner.style.cssText = `
    position: fixed; top: 52px; left: 0; right: 0; z-index: 9999;
    padding: 8px 16px; font-size: 13px; text-align: center;
    background: ${type === 'warning' ? 'var(--warning-light)' : 'var(--error-light)'};
    color: ${type === 'warning' ? 'var(--warning)' : 'var(--error)'};
    border-bottom: 1px solid currentColor;
  `;
  banner.innerHTML = htmlMsg;
  document.body.appendChild(banner);
}

// ── Whiteboard ─────────────────────────────────────────────────────────
async function loadCurrentWhiteboard() {
  // Parse URL params ONCE then clean up so refresh doesn't re-trigger
  const params = new URLSearchParams(window.location.search);
  const wbId = params.get('wb');
  const isNew = params.get('new');

  // Clear URL params to prevent re-triggering on F5
  if (wbId || isNew) {
    const cleanUrl = window.location.pathname;
    history.replaceState(null, '', cleanUrl);
  }

  if (isNew) {
    createNewWhiteboard();
    return;
  }

  if (wbId) {
    state.pendingWhiteboardId = wbId;
    const wb = await sendMsg(MSG.LOAD_WHITEBOARD, { id: wbId });
    if (wb) {
      state.pendingWhiteboardId = null;
      loadWhiteboard(wb);
      return;
    }
  }

  // Fall back to last opened
  const lastId = localStorage.getItem('lastWhiteboardId');
  if (lastId) {
    if (!state.pendingWhiteboardId) state.pendingWhiteboardId = lastId;
    const wb = await sendMsg(MSG.LOAD_WHITEBOARD, { id: lastId });
    if (wb) {
      state.pendingWhiteboardId = null;
      loadWhiteboard(wb);
      return;
    }
  }

  createNewWhiteboard();
}

function createNewWhiteboard() {
  state.pendingWhiteboardId = null;
  const id = `wb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  state.currentWhiteboard = {
    id,
    title: '',
    rawIdeas: '',
    normalizedText: '',
    processedData: null,
    history: [],
    mindmapView: null,
    starred: false,
    mindmapColorMode: 'category',
    status: STATUS.DRAFT,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  state.processedData = null;
  state.normalizedText = '';
  state.selectedHistorySnapshotId = null;
  els.wbTitle.value = '';
  els.mindmapColorMode.value = 'category';
  els.rawIdeas.value = '';
  els.outputSearch.value = '';
  els.outputPriorityFilter.value = 'all';
  state.outputSearch = '';
  state.outputPriority = 'all';
  resetOutput();
  resetNormalizedOutput();
  resetMindmap();
  resetInsights();
  resetActions();
  localStorage.setItem('lastWhiteboardId', id);
  state.isDirty = false;
  renderBoardMeta();
  updateWordCount();
  updateSelectionStatus();
}

function loadWhiteboard(wb) {
  state.pendingWhiteboardId = null;
  state.currentWhiteboard = {
    ...wb,
    history: Array.isArray(wb.history) ? wb.history : [],
    mindmapView: wb.mindmapView || null,
    starred: Boolean(wb.starred),
    mindmapColorMode: wb.mindmapColorMode || 'category',
  };
  state.processedData = wb.processedData || null;
  state.normalizedText = wb.normalizedText || '';
  state.selectedHistorySnapshotId = null;
  state.outputEditMode = false;
  els.wbTitle.value = wb.title || '';
  els.mindmapColorMode.value = wb.mindmapColorMode || 'category';
  state.mindmapColorMode = wb.mindmapColorMode || 'category';
  els.rawIdeas.value = wb.rawIdeas || '';
  updateWordCount();
  updateSelectionStatus();
  localStorage.setItem('lastWhiteboardId', wb.id);
  state.isDirty = false;
  renderBoardMeta();

  if (wb.processedData) {
    renderOutput(wb.processedData);
    renderMindmap(wb.processedData, wb.title);
    renderInsights(wb.processedData);
    renderActions(wb.processedData);
  } else {
    resetOutput();
    resetMindmap();
    resetInsights();
    resetActions();
  }

  if (wb.normalizedText) {
    renderNormalizedOutput(wb.normalizedText);
  } else {
    resetNormalizedOutput();
  }
}

function renderBoardMeta() {
  const starred = Boolean(state.currentWhiteboard?.starred);
  els.btnStar.textContent = starred ? '★ Starred' : '☆ Star';
  els.btnStar.classList.toggle('is-active', starred);
}

async function toggleStarred() {
  if (!state.currentWhiteboard) return;
  state.currentWhiteboard = {
    ...state.currentWhiteboard,
    starred: !state.currentWhiteboard.starred,
  };
  renderBoardMeta();
  const saved = await saveCurrentWhiteboard();
  showToast(saved ? 'Star state updated.' : 'Star state updated locally. Saving is still pending.', saved ? 'success' : 'warning');
}

// ── Auto-save ──────────────────────────────────────────────────────────
function scheduleAutoSave() {
  clearTimeout(state.autoSaveTimer);
  state.isDirty = true;
  state.autoSaveTimer = setTimeout(() => {
    autoSave().catch((err) => console.warn('[editor] autosave failed:', err));
  }, state.autoSaveDelay);
}

async function autoSave() {
  if (!state.isDirty || !state.currentWhiteboard) return false;
  const saved = await saveCurrentWhiteboard();
  if (saved) {
    state.isDirty = false;
    updateSyncStatus('saved');
  }
  return saved;
}

async function saveCurrentWhiteboard() {
  if (!state.currentWhiteboard || !state.swReady) return false;
  const wb = {
    ...state.currentWhiteboard,
    title: els.wbTitle.value.trim() || 'Untitled',
    starred: Boolean(state.currentWhiteboard?.starred),
    mindmapColorMode: state.mindmapColorMode || 'category',
    rawIdeas: els.rawIdeas.value,
    normalizedText: state.normalizedText,
    processedData: state.processedData,
    updatedAt: new Date().toISOString(),
  };
  delete wb.boardType;
  delete wb.boardTags;
  delete wb.archived;
  delete wb.linkedWhiteboardIds;
  const saved = await sendMsg(MSG.SAVE_WHITEBOARD, wb);
  if (saved) {
    state.currentWhiteboard = saved;
    return true;
  }
  return false;
}

function normalizeProcessedData(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('AI result must be a JSON object.');
  }

  const structureIssues = [];
  if (!Array.isArray(data.categories)) {
    structureIssues.push('missing `categories` array');
  } else if (data.categories.length === 0) {
    structureIssues.push('`categories` is empty');
  }

  if (data.categories?.some((category) => !Array.isArray(category?.ideas))) {
    structureIssues.push('each category must include an `ideas` array');
  }

  const categories = Array.isArray(data.categories)
    ? data.categories.map((category, catIndex) => ({
      ...category,
      id: category?.id || `cat_${catIndex + 1}`,
      name: typeof category?.name === 'string' && category.name.trim() ? category.name : `Category ${catIndex + 1}`,
      description: typeof category?.description === 'string' ? category.description : '',
      ideas: Array.isArray(category?.ideas)
        ? category.ideas.map((idea, ideaIndex) => ({
          ...idea,
          id: idea?.id || `idea_${catIndex + 1}_${ideaIndex + 1}`,
          original: typeof idea?.original === 'string' ? idea.original : '',
          expanded: typeof idea?.expanded === 'string' && idea.expanded.trim()
            ? idea.expanded
            : (typeof idea?.original === 'string' ? idea.original : `Idea ${ideaIndex + 1}`),
          tags: Array.isArray(idea?.tags) ? idea.tags.filter(Boolean) : [],
          nextSteps: Array.isArray(idea?.nextSteps) ? idea.nextSteps.filter(Boolean) : [],
          priority: ['high', 'medium', 'low'].includes(idea?.priority) ? idea.priority : 'medium',
        }))
        : [],
    }))
    : [];

  if (categories.length > 0 && categories.every((category) => category.ideas.length === 0)) {
    structureIssues.push('all categories are empty; at least one idea is required');
  }

  if (structureIssues.length > 0) {
    throw new Error(`JSON parsed, but the structure is incomplete: ${structureIssues.join('; ')}.`);
  }

  return {
    ...data,
    title: typeof data.title === 'string' ? data.title : '',
    summary: typeof data.summary === 'string' ? data.summary : '',
    categories,
    relationships: Array.isArray(data.relationships) ? data.relationships : [],
    suggestedConnections: Array.isArray(data.suggestedConnections) ? data.suggestedConnections : [],
    insights: Array.isArray(data.insights) ? data.insights : [],
    overallPriority: typeof data.overallPriority === 'string' ? data.overallPriority : 'medium',
    mindmapStructure: data.mindmapStructure && typeof data.mindmapStructure === 'object'
      ? data.mindmapStructure
      : null,
  };
}

async function applyProcessedData(processedData) {
  const normalized = normalizeProcessedData(processedData);
  const now = new Date().toISOString();

  if (!state.currentWhiteboard) {
    const id = `wb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    state.currentWhiteboard = {
      id,
      title: '',
      rawIdeas: els.rawIdeas.value,
      processedData: null,
      history: [],
      mindmapView: null,
      starred: state.currentWhiteboard?.starred || false,
      mindmapColorMode: state.mindmapColorMode || 'category',
      status: STATUS.DRAFT,
      createdAt: now,
      updatedAt: now,
    };
    localStorage.setItem('lastWhiteboardId', id);
  }

  if (!els.wbTitle.value.trim() && normalized.title) {
    els.wbTitle.value = normalized.title;
  }

  state.processedData = normalized;
  state.currentWhiteboard = {
    ...state.currentWhiteboard,
    title: els.wbTitle.value.trim() || normalized.title || state.currentWhiteboard.title || 'Untitled',
    rawIdeas: els.rawIdeas.value,
    processedData: normalized,
    status: STATUS.COMPLETED,
    updatedAt: now,
  };

  renderOutput(normalized);
  renderMindmap(normalized, els.wbTitle.value);
  renderInsights(normalized);
  renderActions(normalized);

  const saved = await saveCurrentWhiteboard();
  state.isDirty = !saved;
  return { saved, processedData: normalized };
}

async function applyNormalizedText(normalizedText) {
  const text = (normalizedText || '').trim();
  if (!text) {
    throw new Error('Normalized text is empty.');
  }

  const now = new Date().toISOString();

  if (!state.currentWhiteboard) {
    const id = `wb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    state.currentWhiteboard = {
      id,
      title: '',
      rawIdeas: els.rawIdeas.value,
      normalizedText: '',
      processedData: null,
      history: [],
      mindmapView: null,
      starred: state.currentWhiteboard?.starred || false,
      mindmapColorMode: state.mindmapColorMode || 'category',
      status: STATUS.DRAFT,
      createdAt: now,
      updatedAt: now,
    };
    localStorage.setItem('lastWhiteboardId', id);
  }

  state.normalizedText = text;
  state.currentWhiteboard = {
    ...state.currentWhiteboard,
    title: els.wbTitle.value.trim() || state.currentWhiteboard.title || 'Untitled',
    rawIdeas: els.rawIdeas.value,
    normalizedText: text,
    status: STATUS.COMPLETED,
    updatedAt: now,
  };

  renderNormalizedOutput(text);

  const saved = await saveCurrentWhiteboard();
  state.isDirty = !saved;
  return { saved, normalizedText: text };
}

function getSelectedRawIdeas() {
  const { selectionStart = 0, selectionEnd = 0, value = '' } = els.rawIdeas;
  if (selectionEnd <= selectionStart) return '';
  return value.slice(selectionStart, selectionEnd).trim();
}

function getProcessingScope(selectionOnly = false) {
  const fullText = els.rawIdeas.value.trim();
  if (!selectionOnly) {
    if (!fullText) throw new Error('Please enter some ideas first.');
    return { text: fullText, label: 'full whiteboard' };
  }

  const selectedText = getSelectedRawIdeas();
  if (!selectedText) {
    throw new Error('Select part of the raw ideas first.');
  }
  return { text: selectedText, label: 'selected text' };
}

function updateSelectionStatus() {
  const selection = getSelectedRawIdeas();
  const hasSelection = Boolean(selection);
  els.btnProcessSelection.disabled = !state.swReady || !hasSelection;
  els.btnNormalizeSelection.disabled = !state.swReady || !hasSelection;
}

function appendRawIdeas(text, mode = 'append') {
  const incoming = (text || '').trim();
  if (!incoming) return false;

  const current = els.rawIdeas.value.trim();
  if (!current || mode === 'replace') {
    els.rawIdeas.value = incoming;
  } else {
    els.rawIdeas.value = `${els.rawIdeas.value.replace(/\s*$/, '')}\n\n${incoming}`;
  }

  updateWordCount();
  updateSelectionStatus();
  scheduleAutoSave();
  return true;
}

async function pasteClipboardIntoRawIdeas() {
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) {
      showToast('Clipboard is empty.', 'warning');
      return;
    }

    appendRawIdeas(text);
    showToast('Clipboard appended to Raw Ideas.', 'success');
  } catch (err) {
    showToast(`Could not read clipboard: ${err.message || err}`, 'error', 5000);
  }
}

function deepCopy(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function getHistorySnapshots() {
  return Array.isArray(state.currentWhiteboard?.history) ? state.currentWhiteboard.history : [];
}

function createHistorySnapshot(kind, label) {
  const now = new Date().toISOString();
  return {
    id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    kind,
    label,
    createdAt: now,
    title: els.wbTitle.value.trim() || state.currentWhiteboard?.title || 'Untitled',
    rawIdeas: els.rawIdeas.value,
    normalizedText: state.normalizedText || '',
    processedData: deepCopy(state.processedData),
  };
}

function recordHistorySnapshot(kind, label) {
  if (!state.currentWhiteboard) return null;
  const snapshot = createHistorySnapshot(kind, label);
  const nextHistory = [snapshot, ...getHistorySnapshots()].slice(0, HISTORY_LIMIT);
  state.currentWhiteboard = {
    ...state.currentWhiteboard,
    history: nextHistory,
  };
  return snapshot;
}

function renderHistoryPreview(snapshot) {
  if (!snapshot) {
    els.historyPreview.innerHTML = '<div class="history-preview-empty">Choose a snapshot to preview it here.</div>';
    return;
  }

  const categoryCount = snapshot.processedData?.categories?.length || 0;
  const ideaCount = (snapshot.processedData?.categories || []).reduce((sum, cat) => sum + (cat.ideas || []).length, 0);

  els.historyPreview.innerHTML = `
    <div class="history-preview-title">${escHtml(snapshot.label || 'Snapshot')}</div>
    <div class="history-preview-meta">${escHtml(new Date(snapshot.createdAt).toLocaleString())} · ${escHtml(snapshot.kind || 'snapshot')}</div>
    <div class="history-preview-section">
      <div class="history-preview-section-title">Title</div>
      <div class="history-preview-text">${escHtml(snapshot.title || 'Untitled')}</div>
    </div>
    <div class="history-preview-section">
      <div class="history-preview-section-title">Raw Ideas</div>
      <div class="history-preview-text">${escHtml((snapshot.rawIdeas || '').slice(0, 180) || '(empty)')}</div>
    </div>
    <div class="history-preview-section">
      <div class="history-preview-section-title">Normalized</div>
      <div class="history-preview-text">${escHtml((snapshot.normalizedText || '').slice(0, 180) || '(empty)')}</div>
    </div>
    <div class="history-preview-section">
      <div class="history-preview-section-title">Organized Output</div>
      <div class="history-preview-text">${categoryCount} categories · ${ideaCount} ideas</div>
    </div>
  `;
}

function renderHistoryList() {
  const history = getHistorySnapshots();
  if (!history.length) {
    els.historyList.innerHTML = '<div class="wb-list-empty">No snapshots yet. AI runs and restores will add history here.</div>';
    renderHistoryPreview(null);
    return;
  }

  const selectedId = state.selectedHistorySnapshotId && history.some((snap) => snap.id === state.selectedHistorySnapshotId)
    ? state.selectedHistorySnapshotId
    : history[0].id;
  state.selectedHistorySnapshotId = selectedId;

  els.historyList.innerHTML = '';
  history.forEach((snapshot) => {
    const item = document.createElement('div');
    item.className = `history-item${snapshot.id === selectedId ? ' active' : ''}`;
    item.innerHTML = `
      <div class="history-item-title">${escHtml(snapshot.label || 'Snapshot')}</div>
      <div class="history-item-meta">${escHtml(new Date(snapshot.createdAt).toLocaleString())}</div>
      <div class="history-item-actions">
        <button class="btn btn-ghost btn-sm" type="button" data-action="preview">Preview</button>
        <button class="btn btn-secondary btn-sm" type="button" data-action="restore">Restore</button>
      </div>
    `;

    item.addEventListener('click', (event) => {
      const action = event.target?.dataset?.action || 'preview';
      state.selectedHistorySnapshotId = snapshot.id;
      renderHistoryList();
      if (action === 'restore') {
        restoreHistorySnapshot(snapshot.id).catch((err) => {
          showToast(`Restore failed: ${err.message || err}`, 'error', 6000);
        });
        return;
      }
      renderHistoryPreview(snapshot);
    });

    els.historyList.appendChild(item);
  });

  renderHistoryPreview(history.find((snapshot) => snapshot.id === selectedId) || history[0]);
}

function openHistoryModal() {
  state.selectedHistorySnapshotId = getHistorySnapshots()[0]?.id || null;
  els.modalHistory.hidden = false;
  els.modalHistory.style.display = 'flex';
  els.modalHistory.setAttribute('aria-hidden', 'false');
  renderHistoryList();
}

function closeHistoryModal() {
  els.modalHistory.hidden = true;
  els.modalHistory.style.display = 'none';
  els.modalHistory.setAttribute('aria-hidden', 'true');
}

async function restoreHistorySnapshot(snapshotId) {
  const snapshot = getHistorySnapshots().find((item) => item.id === snapshotId);
  if (!snapshot || !state.currentWhiteboard) {
    throw new Error('Snapshot not found.');
  }

  recordHistorySnapshot('restore', 'Before restore');
  const history = getHistorySnapshots();
  const restored = {
    ...state.currentWhiteboard,
    title: snapshot.title || state.currentWhiteboard.title || '',
    rawIdeas: snapshot.rawIdeas || '',
    normalizedText: snapshot.normalizedText || '',
    processedData: deepCopy(snapshot.processedData),
    history,
    updatedAt: new Date().toISOString(),
  };

  loadWhiteboard(restored);
  const saved = await saveCurrentWhiteboard();
  renderHistoryList();
  showToast(saved ? 'Snapshot restored.' : 'Snapshot restored locally. Saving is still pending.', saved ? 'success' : 'warning', 5000);
}

function buildLineDiff(beforeText, afterText) {
  const before = (beforeText || '').split(/\r?\n/);
  const after = (afterText || '').split(/\r?\n/);
  const rows = before.length;
  const cols = after.length;
  const dp = Array.from({ length: rows + 1 }, () => Array(cols + 1).fill(0));

  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = cols - 1; j >= 0; j -= 1) {
      if (before[i] === after[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const operations = [];
  let i = 0;
  let j = 0;
  while (i < rows && j < cols) {
    if (before[i] === after[j]) {
      operations.push({ type: 'same', text: before[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      operations.push({ type: 'removed', text: before[i] });
      i += 1;
    } else {
      operations.push({ type: 'added', text: after[j] });
      j += 1;
    }
  }

  while (i < rows) {
    operations.push({ type: 'removed', text: before[i] });
    i += 1;
  }

  while (j < cols) {
    operations.push({ type: 'added', text: after[j] });
    j += 1;
  }

  return operations;
}

function renderNormalizeDiff(rawIdeas, normalizedText) {
  const normalized = (normalizedText || '').trim();
  if (!normalized) {
    els.normalizeDiffSection.hidden = true;
    els.normalizeDiffContent.innerHTML = '';
    return;
  }

  const operations = buildLineDiff(rawIdeas || '', normalized);
  els.normalizeDiffSection.hidden = false;
  els.normalizeDiffContent.innerHTML = operations.map((op) => {
    const marker = op.type === 'added' ? '+' : op.type === 'removed' ? '-' : '=';
    return `
      <div class="diff-line ${op.type}">
        <span class="diff-line-marker">${marker}</span>
        <span class="diff-line-text">${escHtml(op.text || ' ')}</span>
      </div>
    `;
  }).join('');
}

function buildManualAIPrompt(selectionOnly = false) {
  const { text: rawIdeas, label } = getProcessingScope(selectionOnly);
  const scopeLine = selectionOnly ? `Scope: ${label}. Only organize the selected excerpt.` : '';
  if (!rawIdeas) {
    throw new Error('Please enter some ideas first.');
  }

  const title = els.wbTitle.value.trim();

  return [
    'Organize this whiteboard into structured JSON for AI Whiteboard.',
    'Return valid JSON only. Do not add commentary before or after the JSON.',
    AI_SYSTEM_PROMPT,
    title ? `Current whiteboard title: ${title}` : '',
    scopeLine,
    'Raw ideas:',
    rawIdeas,
  ].filter(Boolean).join('\n\n');
}

function buildNormalizePrompt(selectionOnly = false) {
  const { text: rawIdeas, label } = getProcessingScope(selectionOnly);
  const title = els.wbTitle.value.trim();

  return [
    'Normalize this whiteboard without changing its meaning.',
    'Return plain text only. No JSON. No markdown code fences.',
    AI_NORMALIZE_PROMPT,
    title ? `Current whiteboard title: ${title}` : '',
    selectionOnly ? `Scope: ${label}. Only normalize the selected excerpt.` : '',
    'Raw ideas:',
    rawIdeas,
  ].filter(Boolean).join('\n\n');
}

function extractJsonPayload(text) {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('The pasted result is empty.');
  }

  const candidates = [trimmed];
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) candidates.unshift(fenced[1].trim());

  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      const firstBrace = candidate.indexOf('{');
      const lastBrace = candidate.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        try {
          return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
        } catch {
          // Continue trying other candidates.
        }
      }
    }
  }

  throw new Error('Could not find valid JSON in the pasted result.');
}

async function copyManualPrompt() {
  try {
    const prompt = buildManualAIPrompt();
    await navigator.clipboard.writeText(prompt);
    showToast('AI prompt copied. Run it in ChatGPT, Gemini, or DeepSeek, then paste the JSON result here.', 'success', 5000);
  } catch (err) {
    showToast(`Could not copy prompt: ${err.message || err}`, 'error', 5000);
  }
}

async function copyNormalizePrompt() {
  try {
    const prompt = buildNormalizePrompt();
    await navigator.clipboard.writeText(prompt);
    showToast('Normalize prompt copied. Run it in your AI chat, then paste the cleaned text into the Normalize tab.', 'success', 5000);
  } catch (err) {
    showToast(`Could not copy normalize prompt: ${err.message || err}`, 'error', 5000);
  }
}

function openPasteJsonModal() {
  els.pasteJsonError.hidden = true;
  els.modalPasteJson.hidden = false;
  els.modalPasteJson.style.display = 'flex';
  els.modalPasteJson.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => els.pasteJsonInput.focus());
}

function closePasteJsonModal() {
  els.modalPasteJson.hidden = true;
  els.modalPasteJson.style.display = 'none';
  els.modalPasteJson.setAttribute('aria-hidden', 'true');
  els.pasteJsonError.hidden = true;
  els.pasteJsonError.textContent = '';
}

function openPasteNormalizeModal() {
  els.pasteNormalizeError.hidden = true;
  els.modalPasteNormalize.hidden = false;
  els.modalPasteNormalize.style.display = 'flex';
  els.modalPasteNormalize.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => els.pasteNormalizeInput.focus());
}

function closePasteNormalizeModal() {
  els.modalPasteNormalize.hidden = true;
  els.modalPasteNormalize.style.display = 'none';
  els.modalPasteNormalize.setAttribute('aria-hidden', 'true');
  els.pasteNormalizeError.hidden = true;
  els.pasteNormalizeError.textContent = '';
}

function showPasteJsonError(message) {
  els.pasteJsonError.hidden = false;
  els.pasteJsonError.textContent = message;
}

function showPasteNormalizeError(message) {
  els.pasteNormalizeError.hidden = false;
  els.pasteNormalizeError.textContent = message;
}

async function pasteJsonFromClipboard() {
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) {
      showPasteJsonError('Clipboard is empty. Copy the AI result first, then try again.');
      return;
    }
    els.pasteJsonInput.value = text;
    els.pasteJsonError.hidden = true;
  } catch (err) {
    showPasteJsonError(`Could not read clipboard automatically. Paste manually instead. ${err.message || ''}`.trim());
  }
}

async function pasteNormalizeFromClipboard() {
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) {
      showPasteNormalizeError('Clipboard is empty. Copy the normalized text first, then try again.');
      return;
    }
    els.pasteNormalizeInput.value = text;
    els.pasteNormalizeError.hidden = true;
  } catch (err) {
    showPasteNormalizeError(`Could not read clipboard automatically. Paste manually instead. ${err.message || ''}`.trim());
  }
}

async function applyPastedJson() {
  try {
    if (els.rawIdeas.value.trim() || state.processedData || state.normalizedText) {
      recordHistorySnapshot('manual-import', 'Before JSON import');
    }
    const parsed = extractJsonPayload(els.pasteJsonInput.value);
    const { saved } = await applyProcessedData(parsed);

    els.pasteJsonInput.value = '';
    closePasteJsonModal();
    if (saved) {
      updateSyncStatus('saved');
      showToast('JSON result imported and saved.', 'success');
    } else {
      updateSyncStatus(state.swReady ? 'error' : 'offline');
      showToast('JSON result imported. It will save once the background service is ready.', 'warning', 5000);
    }
  } catch (err) {
    showPasteJsonError(err.message || String(err));
  }
}

async function applyPastedNormalize() {
  try {
    const text = els.pasteNormalizeInput.value.trim();
    if (!text) {
      throw new Error('Please paste the normalized text first.');
    }

    if (els.rawIdeas.value.trim() || state.processedData || state.normalizedText) {
      recordHistorySnapshot('manual-normalize', 'Before normalized text import');
    }
    const { saved } = await applyNormalizedText(text);
    els.pasteNormalizeInput.value = '';
    closePasteNormalizeModal();
    switchTab('normalize');

    if (saved) {
      updateSyncStatus('saved');
      showToast('Normalized text imported and saved.', 'success');
    } else {
      updateSyncStatus(state.swReady ? 'error' : 'offline');
      showToast('Normalized text imported. It will save once the background service is ready.', 'warning', 5000);
    }
  } catch (err) {
    showPasteNormalizeError(err.message || String(err));
  }
}

// ── AI Processing ──────────────────────────────────────────────────────
function buildActionableAIError(error, mode = 'organize') {
  const raw = error?.message || String(error || 'Unknown error');
  const normalized = raw.toLowerCase();
  const fallback = mode === 'organize'
    ? 'Copy AI Prompt + Paste JSON Result'
    : 'Copy Normalize Prompt + Paste Result';

  if (normalized.includes('api key') || normalized.includes('not configured') || normalized.includes('no key')) {
    return `${raw} Open Settings to add a valid API key, or use ${fallback}.`;
  }

  if (normalized.includes('quota') || normalized.includes('rate limit') || normalized.includes('429')) {
    return `${raw} Try another provider in Settings, wait for quota reset, or use ${fallback}.`;
  }

  if (normalized.includes('timed out') || normalized.includes('network') || normalized.includes('failed to fetch')) {
    return `${raw} Check connectivity, then retry or use ${fallback}.`;
  }

  return `${raw} You can also switch provider or use ${fallback}.`;
}

async function processWithAI(selectionOnly = false) {
  let scope;
  try {
    scope = getProcessingScope(selectionOnly);
  } catch (err) {
    showToast(err.message || String(err), 'warning');
    return;
  }

  if (!state.swReady) {
    showToast('Service not ready. Please reload.', 'error');
    return;
  }

  setProcessing(true);
  updateSyncStatus('processing');

  try {
    recordHistorySnapshot(
      selectionOnly ? 'organize-selection' : 'organize',
      selectionOnly ? 'Before AI organize selection' : 'Before AI organize'
    );
    await saveCurrentWhiteboard();

    const processedData = await sendMsgOrThrow(MSG.PROCESS_IDEAS, {
      rawIdeas: scope.text,
      whiteboardId: state.currentWhiteboard.id,
    });
    const { processedData: normalizedData, saved } = await applyProcessedData(processedData);

    showToast(
      saved
        ? `Ideas organized successfully for the ${scope.label}. ✨`
        : `Ideas organized for the ${scope.label}, but saving has not completed yet.`,
      saved ? 'success' : 'warning'
    );
    state.processedData = normalizedData;
    updateSyncStatus(saved ? 'synced' : 'error');
  } catch (err) {
    showToast(buildActionableAIError(err, 'organize'), 'error', 8000);
    updateSyncStatus('error');
  } finally {
    setProcessing(false);
  }
}

async function normalizeWithAI(selectionOnly = false) {
  let scope;
  try {
    scope = getProcessingScope(selectionOnly);
  } catch (err) {
    showToast(err.message || String(err), 'warning');
    return;
  }

  if (!state.swReady) {
    showToast('Service not ready. Please reload.', 'error');
    return;
  }

  const originalLabel = els.btnNormalizeText.textContent;
  els.btnNormalizeText.disabled = true;
  els.btnProcess.disabled = true;
  els.btnProcessSelection.disabled = true;
  els.btnNormalizeSelection.disabled = true;
  els.btnNormalizeText.textContent = 'Normalizing...';
  updateSyncStatus('processing');

  try {
    recordHistorySnapshot(
      selectionOnly ? 'normalize-selection' : 'normalize',
      selectionOnly ? 'Before AI normalize selection' : 'Before AI normalize'
    );
    await saveCurrentWhiteboard();
    const normalizedText = await sendMsgOrThrow(MSG.NORMALIZE_IDEAS, {
      rawIdeas: scope.text,
      whiteboardId: state.currentWhiteboard.id,
    });

    const { saved } = await applyNormalizedText(normalizedText);
    switchTab('normalize');
    showToast(
      saved
        ? `Notes normalized successfully for the ${scope.label}.`
        : `Notes normalized for the ${scope.label}, but saving has not completed yet.`,
      saved ? 'success' : 'warning'
    );
    updateSyncStatus(saved ? 'saved' : 'error');
  } catch (err) {
    showToast(buildActionableAIError(err, 'normalize'), 'error', 8000);
    updateSyncStatus('error');
  } finally {
    els.btnNormalizeText.disabled = false;
    els.btnProcess.disabled = false;
    els.btnNormalizeText.textContent = originalLabel.trim() || 'Normalize with AI';
    updateWordCount();
    updateSelectionStatus();
  }
}

function setProcessing(active) {
  els.btnProcess.disabled = active;
  if (active) {
    els.btnNormalizeText.disabled = true;
    els.btnProcessSelection.disabled = true;
    els.btnNormalizeSelection.disabled = true;
  }
  els.processingBar.hidden = !active;

  if (active) {
    els.processIcon.textContent = '';
    els.processText.textContent = 'Processing...';
    const steps = [
      'Analyzing ideas...',
      'Identifying themes...',
      'Building connections...',
      'Generating mindmap...',
    ];
    let i = 0;
    state.processingInterval = setInterval(() => {
      els.processingLabel.textContent = steps[i++ % steps.length];
    }, 1800);
  } else {
    clearInterval(state.processingInterval);
    els.processIcon.textContent = '🧠';
    els.processText.textContent = 'Organize with AI';
    els.processingLabel.textContent = 'Analyzing ideas...';
    // Re-enable only if there's content
    updateWordCount();
  }
}

// ── Render Output ──────────────────────────────────────────────────────
function getFilteredProcessedData(data) {
  const query = state.outputSearch.trim().toLowerCase();
  const priority = state.outputPriority;
  const totalIdeas = (data?.categories || []).reduce((sum, cat) => sum + (cat.ideas || []).length, 0);
  const filtersActive = Boolean(query) || priority !== 'all';

  if (!data) {
    return {
      data: null,
      categories: [],
      totalIdeas: 0,
      filteredIdeas: 0,
      filtersActive: false,
    };
  }

  const categories = (data.categories || [])
    .map((cat) => {
      const categoryText = [cat.name, cat.description].filter(Boolean).join(' ').toLowerCase();
      const categoryMatches = query ? categoryText.includes(query) : true;

      const ideas = (cat.ideas || []).filter((idea) => {
        if (priority !== 'all' && (idea.priority || 'medium') !== priority) {
          return false;
        }

        if (!query) {
          return true;
        }

        const ideaText = [
          idea.original,
          idea.expanded,
          ...(idea.tags || []),
          ...(idea.nextSteps || []),
        ].filter(Boolean).join(' ').toLowerCase();

        return categoryMatches || ideaText.includes(query);
      });

      return {
        ...cat,
        ideas,
      };
    })
    .filter((cat) => cat.ideas.length > 0);

  const filteredIdeas = categories.reduce((sum, cat) => sum + cat.ideas.length, 0);
  return {
    data: {
      ...data,
      categories,
    },
    categories,
    totalIdeas,
    filteredIdeas,
    filtersActive,
  };
}

function updateOutputToolbarState() {
  const editing = state.outputEditMode;
  els.outputSearch.disabled = editing;
  els.outputPriorityFilter.disabled = editing;
  els.btnEditOutput.hidden = !state.processedData;
  els.btnEditOutput.textContent = editing ? '💾 Done' : '✏️ Edit';
  els.btnEditOutput.classList.toggle('is-active', editing);
}

function moveIdeaToCategory(source, targetCategoryIndex) {
  if (!source || !state.processedData?.categories?.length) return;
  const sourceCategory = state.processedData.categories[source.categoryIndex];
  const targetCategory = state.processedData.categories[targetCategoryIndex];
  if (!sourceCategory || !targetCategory) return;

  const [idea] = sourceCategory.ideas.splice(source.ideaIndex, 1);
  if (!idea) return;
  targetCategory.ideas.push(idea);
  state.draggedIdea = null;
  renderOutput(state.processedData);
}

async function toggleOutputEditMode() {
  if (!state.processedData) return;
  state.outputEditMode = !state.outputEditMode;
  updateOutputToolbarState();

  if (state.outputEditMode) {
    renderOutput(state.processedData);
    return;
  }

  renderMindmap(state.processedData, els.wbTitle.value);
  renderInsights(state.processedData);
  renderActions(state.processedData);
  renderOutput(state.processedData);
  const saved = await saveCurrentWhiteboard();
  showToast(saved ? 'Organized output updated.' : 'Organized output updated locally. Saving is still pending.', saved ? 'success' : 'warning');
}

function renderOutput(data) {
  if (!data) return;

  els.emptyState.hidden = true;
  els.outputContent.hidden = false;
  updateOutputToolbarState();
  els.btnCopyOutput.hidden = false;
  els.btnSyncObsidian.hidden = false;

  const filtered = state.outputEditMode ? {
    data,
    categories: data.categories || [],
    totalIdeas: (data.categories || []).reduce((sum, cat) => sum + (cat.ideas || []).length, 0),
    filteredIdeas: (data.categories || []).reduce((sum, cat) => sum + (cat.ideas || []).length, 0),
    filtersActive: false,
  } : getFilteredProcessedData(data);
  const viewData = filtered.data || data;
  const container = els.outputContent;
  container.innerHTML = '';
  els.outputResultCount.hidden = false;
  els.outputResultCount.textContent = state.outputEditMode ? 'Editing mode' : `${filtered.filteredIdeas}/${filtered.totalIdeas} ideas`;

  if (filtered.filtersActive && filtered.filteredIdeas === 0) {
    container.innerHTML = '<div class="output-filter-empty">No ideas match the current search or priority filter.</div>';
    return;
  }

  if (state.outputEditMode || viewData.title || viewData.summary) {
    const summaryEl = document.createElement('div');
    summaryEl.className = 'output-summary';
    if (state.outputEditMode) {
      summaryEl.innerHTML = `
        <input class="output-editor-field" id="editOutputTitle" value="${escHtml(viewData.title || '')}" placeholder="Structured title" />
        <textarea class="output-editor-textarea" id="editOutputSummary" placeholder="Structured summary">${escHtml(viewData.summary || '')}</textarea>
      `;
      const titleInput = summaryEl.querySelector('#editOutputTitle');
      const summaryInput = summaryEl.querySelector('#editOutputSummary');
      titleInput.addEventListener('input', () => {
        state.processedData.title = titleInput.value;
      });
      summaryInput.addEventListener('input', () => {
        state.processedData.summary = summaryInput.value;
      });
    } else {
      summaryEl.innerHTML = `
        ${viewData.title ? `<div class="output-summary-title">${escHtml(viewData.title)}</div>` : ''}
        ${viewData.summary ? `<p class="output-summary-text">${escHtml(viewData.summary)}</p>` : ''}
      `;
    }
    container.appendChild(summaryEl);
  }

  (viewData.categories || []).forEach((cat, catIndex) => {
    const catColor = cat.color || COLORS.ROOT;
    const card = document.createElement('div');
    card.className = 'category-card';

    const header = document.createElement('div');
    header.className = 'category-header';
    header.style.background = catColor;
    if (state.outputEditMode) {
      header.innerHTML = `
        <span class="category-dot"></span>
        <span class="category-name">Category ${catIndex + 1}</span>
        <span class="category-count">${(cat.ideas || []).length} ideas</span>
      `;
    } else {
      header.innerHTML = `
        <span class="category-dot"></span>
        <span class="category-name">${escHtml(cat.name)}</span>
        <span class="category-count">${(cat.ideas || []).length} ideas</span>
        <span class="category-toggle">▼</span>
      `;
    }

    const body = document.createElement('div');
    body.className = 'category-body';
    if (state.outputEditMode) {
      body.addEventListener('dragover', (event) => event.preventDefault());
      body.addEventListener('drop', (event) => {
        event.preventDefault();
        moveIdeaToCategory(state.draggedIdea, catIndex);
      });

      const meta = document.createElement('div');
      meta.className = 'category-editor-meta';
      meta.innerHTML = `
        <input class="output-editor-field" placeholder="Category name" value="${escHtml(cat.name || '')}" />
        <textarea class="output-editor-textarea" placeholder="Category description">${escHtml(cat.description || '')}</textarea>
        <div class="drag-hint">Drag idea cards between categories while edit mode is on.</div>
      `;
      const [nameInput, descInput] = meta.querySelectorAll('input, textarea');
      nameInput.addEventListener('input', () => {
        state.processedData.categories[catIndex].name = nameInput.value;
      });
      descInput.addEventListener('input', () => {
        state.processedData.categories[catIndex].description = descInput.value;
      });
      body.appendChild(meta);
    }

    (cat.ideas || []).forEach((idea, ideaIndex) => {
      const priorityColor = COLORS.PRIORITY[idea.priority] || COLORS.PRIORITY.default;
      const ideaEl = document.createElement('div');
      ideaEl.className = 'idea-item';
      if (state.outputEditMode) {
        ideaEl.draggable = true;
        ideaEl.innerHTML = `
          <div class="idea-header">
            <span class="idea-priority-dot" style="background:${priorityColor}"></span>
            <span class="idea-text">Idea ${ideaIndex + 1}</span>
          </div>
          <div class="idea-editor-meta">
            <textarea class="output-editor-textarea" placeholder="Expanded idea text">${escHtml(idea.expanded || idea.original || '')}</textarea>
            <input class="output-editor-field" placeholder="Original idea text" value="${escHtml(idea.original || '')}" />
            <input class="output-editor-field" placeholder="Tags (comma separated)" value="${escHtml((idea.tags || []).join(', '))}" />
            <textarea class="output-editor-textarea" placeholder="Next steps, one per line">${escHtml((idea.nextSteps || []).join('\n'))}</textarea>
            <select class="input-select input-select-sm">
              <option value="high"${idea.priority === 'high' ? ' selected' : ''}>High</option>
              <option value="medium"${!idea.priority || idea.priority === 'medium' ? ' selected' : ''}>Medium</option>
              <option value="low"${idea.priority === 'low' ? ' selected' : ''}>Low</option>
            </select>
            <div class="drag-hint">Drag this card into another category to regroup it.</div>
          </div>
        `;
        const [expandedInput, originalInput, tagsInput, stepsInput, prioritySelect] = ideaEl.querySelectorAll('textarea, input, select');
        expandedInput.addEventListener('input', () => {
          state.processedData.categories[catIndex].ideas[ideaIndex].expanded = expandedInput.value;
        });
        originalInput.addEventListener('input', () => {
          state.processedData.categories[catIndex].ideas[ideaIndex].original = originalInput.value;
        });
        tagsInput.addEventListener('input', () => {
          state.processedData.categories[catIndex].ideas[ideaIndex].tags = tagsInput.value.split(',').map((tag) => tag.trim()).filter(Boolean);
        });
        stepsInput.addEventListener('input', () => {
          state.processedData.categories[catIndex].ideas[ideaIndex].nextSteps = stepsInput.value.split('\n').map((step) => step.trim()).filter(Boolean);
        });
        prioritySelect.addEventListener('change', () => {
          state.processedData.categories[catIndex].ideas[ideaIndex].priority = prioritySelect.value;
        });
        ideaEl.addEventListener('dragstart', () => {
          state.draggedIdea = { categoryIndex: catIndex, ideaIndex };
        });
        ideaEl.addEventListener('dragend', () => {
          state.draggedIdea = null;
        });
      } else {
        ideaEl.innerHTML = `
          <div class="idea-header">
            <span class="idea-priority-dot" style="background:${priorityColor}"></span>
            <span class="idea-text">${escHtml(idea.expanded || idea.original)}</span>
          </div>
          ${idea.original && idea.expanded ? `<div class="idea-original">Original: "${escHtml(idea.original)}"</div>` : ''}
          ${idea.tags?.length ? `<div class="idea-tags">${idea.tags.map((t) => `<span class="idea-tag">${escHtml(t)}</span>`).join('')}</div>` : ''}
          ${idea.nextSteps?.length ? `
            <div class="idea-steps">
              <div class="idea-steps-title">Next Steps</div>
              ${idea.nextSteps.map((s) => `<div class="idea-step">${escHtml(s)}</div>`).join('')}
            </div>
          ` : ''}
        `;
      }
      body.appendChild(ideaEl);
    });

    if (!state.outputEditMode) {
      let collapsed = false;
      header.addEventListener('click', () => {
        collapsed = !collapsed;
        body.style.display = collapsed ? 'none' : '';
        header.querySelector('.category-toggle').textContent = collapsed ? '▶' : '▼';
      });
    }

    card.appendChild(header);
    card.appendChild(body);
    container.appendChild(card);
  });
}

// ── Mindmap ────────────────────────────────────────────────────────────
function persistMindmapView(viewState) {
  if (!state.currentWhiteboard || !viewState) return;
  state.currentWhiteboard = {
    ...state.currentWhiteboard,
    mindmapView: {
      zoom: viewState.zoom,
      panX: viewState.panX,
      panY: viewState.panY,
      collapsedNodeIds: Array.isArray(viewState.collapsedNodeIds) ? [...viewState.collapsedNodeIds] : [],
    },
  };

  clearTimeout(state.viewPersistTimer);
  state.viewPersistTimer = setTimeout(() => {
    saveCurrentWhiteboard().catch((err) => console.warn('[editor] mindmap view save failed:', err));
  }, 900);
}

function renderMindmapOverview(data) {
  if (!data?.categories?.length) {
    els.mindmapOverview.hidden = true;
    els.mindmapOverview.innerHTML = '';
    return;
  }

  els.mindmapOverview.hidden = false;
  els.mindmapOverview.innerHTML = `
    <div class="mindmap-overview-title">Overview</div>
    ${data.categories.map((cat, index) => `
      <button class="mindmap-overview-item" type="button" data-node-id="${escHtml(cat.id || `cat_${index + 1}`)}">
        <span class="mindmap-overview-dot" style="background:${escHtml(cat.color || COLORS.ROOT)}"></span>
        <span class="mindmap-overview-label">${escHtml(cat.name || 'Category')}</span>
        <span class="mindmap-overview-count">${(cat.ideas || []).length}</span>
      </button>
    `).join('')}
  `;

  els.mindmapOverview.querySelectorAll('[data-node-id]').forEach((button) => {
    button.addEventListener('click', () => {
      state.mindmapRenderer?.focusNode(button.dataset.nodeId);
      updateZoomDisplay();
    });
  });
}

function renderMindmap(data, title) {
  const mindmapData = buildMindmapData(data, title, {
    colorMode: state.mindmapColorMode || 'category',
  });
  if (!mindmapData) return;

  if (els.mindmapEmpty) els.mindmapEmpty.style.display = 'none';

  if (!state.mindmapRenderer) {
    state.mindmapRenderer = new MindmapRenderer('mindmapContainer');
    state.mindmapRenderer.onNodeClick = showNodeDetail;
    state.mindmapRenderer.onViewChange = persistMindmapView;
  }

  state.mindmapRenderer.init(mindmapData.nodes, mindmapData.edges, state.currentWhiteboard?.mindmapView || null);
  updateZoomDisplay();
  renderMindmapOverview(data);
}

function resetMindmap() {
  clearTimeout(state.viewPersistTimer);
  if (state.mindmapRenderer) {
    state.mindmapRenderer.destroy();
    state.mindmapRenderer = null;
  }
  if (els.mindmapEmpty) els.mindmapEmpty.style.display = '';
  els.mindmapOverview.hidden = true;
  els.mindmapOverview.innerHTML = '';
}

function showNodeDetail(node) {
  if (!node || node.type === 'root') return;
  els.nodeDetailTitle.textContent = node.label || '';
  els.nodeDetailBody.textContent = node.fullText || '';

  els.nodeDetailTags.innerHTML = '';
  if (node.tags?.length) {
    const tagsEl = document.createElement('div');
    tagsEl.className = 'idea-tags';
    tagsEl.style.marginTop = '8px';
    node.tags.forEach((t) => {
      const span = document.createElement('span');
      span.className = 'idea-tag';
      span.textContent = t;
      tagsEl.appendChild(span);
    });
    els.nodeDetailTags.appendChild(tagsEl);
  }

  els.nodeDetailSteps.innerHTML = '';
  if (node.nextSteps?.length) {
    const stepsEl = document.createElement('div');
    stepsEl.className = 'idea-steps';
    stepsEl.style.marginTop = '8px';
    stepsEl.innerHTML = `<div class="idea-steps-title">Next Steps</div>`;
    node.nextSteps.forEach((s) => {
      const d = document.createElement('div');
      d.className = 'idea-step';
      d.textContent = s;
      stepsEl.appendChild(d);
    });
    els.nodeDetailSteps.appendChild(stepsEl);
  }

  els.nodeDetail.hidden = false;
}

function updateZoomDisplay() {
  if (state.mindmapRenderer) {
    els.zoomDisplay.textContent = `${Math.round(state.mindmapRenderer.zoom * 100)}%`;
  }
}

// ── Insights ───────────────────────────────────────────────────────────
function renderInsights(data) {
  if (!data) return;

  const totalIdeas = (data.categories || []).reduce((sum, c) => sum + (c.ideas || []).length, 0);
  const highPriority = (data.categories || []).reduce(
    (sum, c) => sum + (c.ideas || []).filter((i) => i.priority === 'high').length,
    0
  );

  els.insightsContainer.innerHTML = `
    <div class="insights-grid">
      <div class="insight-card">
        <div class="insight-card-title">Total Ideas</div>
        <div class="insight-card-value">${totalIdeas}</div>
        <div class="insight-card-sub">across ${(data.categories || []).length} categories</div>
      </div>
      <div class="insight-card">
        <div class="insight-card-title">High Priority</div>
        <div class="insight-card-value" style="color:var(--error)">${highPriority}</div>
        <div class="insight-card-sub">ideas need attention</div>
      </div>
      <div class="insight-card">
        <div class="insight-card-title">Relationships</div>
        <div class="insight-card-value" style="color:var(--success)">${(data.relationships || []).length}</div>
        <div class="insight-card-sub">connections found</div>
      </div>
      <div class="insight-card">
        <div class="insight-card-title">Categories</div>
        <div class="insight-card-value" style="color:var(--warning)">${(data.categories || []).length}</div>
        <div class="insight-card-sub">main themes</div>
      </div>
    </div>
    ${data.insights?.length ? `
      <div class="insights-section">
        <div class="insights-section-title">Key Insights</div>
        ${data.insights.map((ins, i) => `
          <div class="insight-item">
            <div class="insight-bullet">${i + 1}</div>
            <span>${escHtml(ins)}</span>
          </div>
        `).join('')}
      </div>
    ` : ''}
    ${data.suggestedConnections?.length ? `
      <div class="insights-section">
        <div class="insights-section-title">Suggested Connections</div>
        ${data.suggestedConnections.map((conn) => `
          <div class="insight-item">
            <div class="insight-bullet">🔗</div>
            <span>${escHtml(conn.reason || '')}</span>
          </div>
        `).join('')}
      </div>
    ` : ''}
  `;
}

function bucketAction(step) {
  const text = step.toLowerCase();
  if (/(wait|waiting|follow up|blocked|depend|pending|reply)/.test(text)) return 'waiting';
  if (/(someday|later|maybe|explore|idea|backlog)/.test(text)) return 'someday';
  if (/(read|research|reference|learn|review|document|note)/.test(text)) return 'reference';
  return 'next';
}

function renderActions(data) {
  if (!data) {
    resetActions();
    return;
  }

  const buckets = {
    next: { title: 'Next Actions', items: [] },
    waiting: { title: 'Waiting', items: [] },
    someday: { title: 'Someday', items: [] },
    reference: { title: 'Reference', items: [] },
  };

  (data.categories || []).forEach((category) => {
    (category.ideas || []).forEach((idea) => {
      (idea.nextSteps || []).forEach((step) => {
        const bucket = bucketAction(step);
        buckets[bucket].items.push({
          text: step,
          category: category.name || 'Category',
          idea: idea.expanded || idea.original || 'Idea',
        });
      });
    });
  });

  const totalActions = Object.values(buckets).reduce((sum, bucket) => sum + bucket.items.length, 0);
  if (totalActions === 0) {
    els.actionsContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">✅</div>
        <p class="empty-title">No next steps found</p>
        <p class="empty-subtitle">AI output needs idea next steps before action mode can bucket them.</p>
      </div>
    `;
    return;
  }

  els.actionsContainer.innerHTML = `
    <div class="actions-grid">
      ${Object.values(buckets).map((bucket) => `
        <section class="action-column">
          <div class="action-column-header">
            <div class="action-column-title">${escHtml(bucket.title)}</div>
            <div class="action-column-count">${bucket.items.length}</div>
          </div>
          <div class="action-column-body">
            ${bucket.items.length ? bucket.items.map((item) => `
              <div class="action-item">
                <div class="action-item-text">${escHtml(item.text)}</div>
                <div class="action-item-meta">${escHtml(item.category)} · ${escHtml(item.idea)}</div>
              </div>
            `).join('') : '<div class="history-preview-empty">No items in this bucket.</div>'}
          </div>
        </section>
      `).join('')}
    </div>
  `;
}

function resetActions() {
  els.actionsContainer.innerHTML = `
    <div class="empty-state">
      <div class="empty-icon">✅</div>
      <p class="empty-title">No actions yet</p>
      <p class="empty-subtitle">Process your ideas first to build an action mode view.</p>
    </div>
  `;
}

function renderNormalizedOutput(text) {
  state.normalizedText = text || '';
  els.normalizedEmpty.hidden = true;
  els.normalizedContent.hidden = false;
  els.btnCopyNormalized.hidden = false;
  els.normalizedContent.textContent = state.normalizedText;
  renderNormalizeDiff(els.rawIdeas.value, state.normalizedText);
}

function resetNormalizedOutput() {
  state.normalizedText = '';
  els.normalizedEmpty.hidden = false;
  els.normalizedContent.hidden = true;
  els.normalizedContent.textContent = '';
  els.btnCopyNormalized.hidden = true;
  els.normalizeDiffSection.hidden = true;
  els.normalizeDiffContent.innerHTML = '';
}

function resetOutput() {
  state.outputEditMode = false;
  els.emptyState.hidden = false;
  els.outputContent.hidden = true;
  els.btnEditOutput.hidden = true;
  els.btnCopyOutput.hidden = true;
  els.btnSyncObsidian.hidden = true;
  els.outputResultCount.hidden = true;
  els.outputResultCount.textContent = '';
  els.outputContent.innerHTML = '';
  updateOutputToolbarState();
}

function resetInsights() {
  els.insightsContainer.innerHTML = `
    <div class="empty-state">
      <div class="empty-icon">📊</div>
      <p class="empty-title">No insights yet</p>
      <p class="empty-subtitle">Process your ideas first to see insights</p>
    </div>
  `;
}

// ── Sync status ────────────────────────────────────────────────────────
function updateSyncStatus(status) {
  const labels = {
    saved: ['online', 'Saved'],
    synced: ['online', 'Synced'],
    processing: ['syncing', 'Processing...'],
    syncing: ['syncing', 'Syncing...'],
    error: ['error', 'Error'],
    offline: ['offline', 'Offline'],
  };
  const [cls, text] = labels[status] || ['offline', 'Offline'];
  els.syncDot.className = `status-dot ${cls}`;
  els.syncText.textContent = text;
}

// ── Open Whiteboard Modal ──────────────────────────────────────────────
function sortWhiteboardsByUpdatedAt(list) {
  return [...(list || [])].sort(
    (a, b) => {
      const starDelta = Number(Boolean(b?.starred)) - Number(Boolean(a?.starred));
      if (starDelta !== 0) return starDelta;
      return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
    }
  );
}

function withTimeout(promise, timeoutMs, message) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

function isActiveModalRequest(requestId) {
  return state.isModalOpen && requestId === state.modalRequestId;
}

function showModal() {
  state.isModalOpen = true;
  els.modalOpen.hidden = false;
  els.modalOpen.style.display = 'flex';
  els.modalOpen.setAttribute('aria-hidden', 'false');
}

function renderWhiteboardListLoading() {
  if (!state.isModalOpen) return;
  els.wbList.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:16px;color:var(--text-muted)"><div class="spinner spinner-sm"></div><span>Loading whiteboards...</span></div>';
}

async function getLocalWhiteboardsFallback() {
  return sortWhiteboardsByUpdatedAt(
    await withTimeout(
      storage.getAll(STORES.WHITEBOARDS),
      1500,
      'Local browser storage did not respond in time.'
    )
  );
}

function renderWhiteboardList(list) {
  if (!state.isModalOpen) return;
  if (!list?.length) {
    els.wbList.innerHTML = '<div class="wb-list-empty">No saved whiteboards yet.<br>Create your first one!</div>';
    return;
  }

  els.wbList.innerHTML = '';
  list.forEach((wb) => {
    const item = document.createElement('button');
    item.className = 'wb-list-item';
    const date = new Date(wb.updatedAt).toLocaleString();
    const ideas = (wb.processedData?.categories || []).reduce(
      (s, c) => s + (c.ideas?.length || 0),
      0
    );
    item.innerHTML = `
      <span class="wb-list-item-icon">${wb.starred ? '⭐' : '💡'}</span>
      <div class="wb-list-item-info">
        <div class="wb-list-item-title">${escHtml(wb.title || 'Untitled')}</div>
        <div class="wb-list-item-meta">${date}${ideas ? ` · ${ideas} ideas` : ''}</div>
      </div>
      <span style="color:var(--text-muted);font-size:18px">›</span>
    `;
    item.addEventListener('click', () => {
      loadWhiteboard(wb);
      closeModal();
    });
    els.wbList.appendChild(item);
  });
}

function renderWhiteboardListError(message) {
  if (!state.isModalOpen) return;
  els.wbList.innerHTML = `
    <div class="wb-list-empty">
      <div style="color:var(--error);margin-bottom:8px">⚠️ Could not load whiteboards</div>
      <div style="font-size:11px;color:var(--text-muted)">${escHtml(message)}</div>
      <button class="btn btn-secondary btn-sm" style="margin-top:12px" id="btnRetryLoad">Retry</button>
    </div>
  `;
  document.getElementById('btnRetryLoad')?.addEventListener('click', () => {
    openWhiteboardModal();
  });
}

async function openWhiteboardModal() {
  const requestId = ++state.modalRequestId;
  showModal();
  renderWhiteboardListLoading();
  const remoteListPromise = sendMsg(MSG.LIST_WHITEBOARDS, {}, 5000);

  let localList = [];
  let localError = null;

  try {
    localList = await getLocalWhiteboardsFallback();
    if (!isActiveModalRequest(requestId)) return;
    if (localList.length > 0) {
      renderWhiteboardList(localList);
    }
  } catch (err) {
    localError = err;
    console.warn('[editor] local whiteboard fallback failed:', err);
    if (!isActiveModalRequest(requestId)) return;
  }

  try {
    const list = await remoteListPromise;
    if (!isActiveModalRequest(requestId)) return;

    if (list === null) {
      const remoteMessage = state.swReady
        ? 'Background service timed out while loading whiteboards.'
        : 'Background service is still starting or unavailable.';

      if (localList.length > 0) {
        showToast(`${remoteMessage} Showing local whiteboards only.`, 'warning', 6000);
      } else if (localError) {
        renderWhiteboardListError(`${remoteMessage} Local browser storage also failed: ${localError.message}`);
      } else {
        renderWhiteboardListError(`${remoteMessage} No local whiteboards were available to show.`);
      }
      return;
    }

    renderWhiteboardList(list);
  } catch (err) {
    console.warn('[editor] remote whiteboard list failed:', err);
    if (!isActiveModalRequest(requestId)) return;

    if (localList.length > 0) {
      showToast(`Could not refresh from background service. Showing local whiteboards only.`, 'warning', 6000);
    } else if (localError) {
      renderWhiteboardListError(`Local browser storage failed: ${localError.message}. Background error: ${String(err)}`);
    } else {
      renderWhiteboardListError(`Unexpected error while loading whiteboards: ${String(err)}`);
    }
  }
}

function closeModal() {
  state.isModalOpen = false;
  state.modalRequestId += 1;
  els.modalOpen.hidden = true;
  els.modalOpen.style.display = 'none';
  els.modalOpen.setAttribute('aria-hidden', 'true');
  els.wbList.innerHTML = '';
}

// ── Export ─────────────────────────────────────────────────────────────
async function exportWhiteboard(format) {
  if (!state.currentWhiteboard?.id) {
    showToast('No whiteboard to export', 'warning');
    return;
  }
  try {
    const result = await sendMsgOrThrow(MSG.EXPORT_WHITEBOARD, {
      id: state.currentWhiteboard.id,
      format,
    });
    const blob = new Blob([result.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = result.filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported as ${format}`, 'success');
  } catch (err) {
    showToast(`Export failed: ${err}`, 'error');
  }
}

// ── Cloud / Obsidian Sync ──────────────────────────────────────────────
async function syncToCloud() {
  if (!state.currentWhiteboard?.id) return;
  updateSyncStatus('syncing');
  try {
    await saveCurrentWhiteboard();
    await sendMsgOrThrow(MSG.SYNC_FIREBASE, { whiteboardId: state.currentWhiteboard.id });
    updateSyncStatus('synced');
    showToast('Synced to cloud ☁️', 'success');
  } catch (err) {
    updateSyncStatus('error');
    showToast(`Sync failed: ${err}`, 'error');
  }
}

async function syncToObsidian() {
  if (!state.currentWhiteboard?.id) return;
  try {
    await saveCurrentWhiteboard();
    await sendMsgOrThrow(MSG.SYNC_OBSIDIAN, { whiteboardId: state.currentWhiteboard.id });
    showToast('Synced to Obsidian 📖', 'success');
  } catch (err) {
    showToast(`Obsidian sync failed: ${err}`, 'error');
  }
}

// ── Utilities ──────────────────────────────────────────────────────────
function updateWordCount() {
  const text = els.rawIdeas.value.trim();
  const words = text ? text.split(/\s+/).length : 0;
  els.wordCount.textContent = `${words} words`;

  // Only allow processing if SW is ready and there's content
  els.btnProcess.disabled = !state.swReady || words < 2;
  els.btnNormalizeText.disabled = !state.swReady || words < 2;
  updateSelectionStatus();
}

function escHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

/**
 * Safe send — ALWAYS resolves, returns null on any error.
 * Detects "Extension context invalidated" and shows reload banner.
 */
function sendMsg(type, payload = {}, timeoutMs = 0) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    let timeoutId = null;
    if (timeoutMs > 0) {
      timeoutId = setTimeout(() => finish(null), timeoutMs);
    }

    if (!chrome?.runtime?.id) {
      // Extension context invalidated (extension was reloaded/updated)
      showBanner('Extension was updated. <a href="" onclick="location.reload();return false">Reload this page</a> to continue.', 'warning');
      if (timeoutId) clearTimeout(timeoutId);
      finish(null);
      return;
    }
    try {
      chrome.runtime.sendMessage({ type, payload }, (response) => {
        if (timeoutId) clearTimeout(timeoutId);
        const err = chrome.runtime.lastError;
        if (err) {
          if (err.message?.includes('Extension context invalidated')) {
            showBanner('Extension was updated. <a href="" onclick="location.reload();return false">Reload this page</a> to continue.', 'warning');
          }
          finish(null);
          return;
        }
        finish(response?.success ? response.data : null);
      });
    } catch {
      if (timeoutId) clearTimeout(timeoutId);
      finish(null);
    }
  });
}

/**
 * Throwing send — rejects on error.
 * Use for user-triggered actions: AI processing, export, sync.
 */
function sendMsgOrThrow(type, payload = {}) {
  return new Promise((resolve, reject) => {
    if (!chrome?.runtime?.id) {
      reject(new Error('Extension context invalidated. Please reload the page.'));
      return;
    }
    try {
      chrome.runtime.sendMessage({ type, payload }, (response) => {
        const err = chrome.runtime.lastError;
        if (err) {
          reject(new Error(err.message));
          return;
        }
        if (response?.success) resolve(response.data);
        else reject(new Error(response?.error || 'Unknown error'));
      });
    } catch (e) {
      reject(e);
    }
  });
}

function showToast(message, type = 'info', duration = 3500) {
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type] || ''}</span><span>${escHtml(message)}</span>`;
  els.toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), duration);
}

// ── Tab navigation ─────────────────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));

  const panel = $(`tab-${tab}`);
  if (panel) panel.classList.add('active');
  document.querySelector(`[data-tab="${tab}"]`)?.classList.add('active');

  if (tab === 'mindmap' && state.processedData && !state.mindmapRenderer) {
    renderMindmap(state.processedData, els.wbTitle.value);
  }

  if (tab === 'mindmap' && state.mindmapRenderer) {
    setTimeout(() => {
      state.mindmapRenderer.width = els.mindmapContainer.clientWidth;
      state.mindmapRenderer.height = els.mindmapContainer.clientHeight;
      state.mindmapRenderer.fitToScreen();
      updateZoomDisplay();
    }, 50);
  }
}

// ── Events ─────────────────────────────────────────────────────────────
function bindEvents() {
  els.rawIdeas.addEventListener('input', () => {
    updateWordCount();
    if (state.normalizedText) {
      renderNormalizeDiff(els.rawIdeas.value, state.normalizedText);
    }
    scheduleAutoSave();
  });
  els.rawIdeas.addEventListener('select', updateSelectionStatus);
  els.rawIdeas.addEventListener('mouseup', updateSelectionStatus);
  els.rawIdeas.addEventListener('keyup', updateSelectionStatus);

  els.wbTitle.addEventListener('input', scheduleAutoSave);

  els.btnProcess.addEventListener('click', processWithAI);
  els.btnProcessSelection.addEventListener('click', () => processWithAI(true));
  els.btnNormalizeSelection.addEventListener('click', () => normalizeWithAI(true));
  els.btnCopyPrompt.addEventListener('click', copyManualPrompt);
  els.btnPasteJson.addEventListener('click', openPasteJsonModal);
  els.btnNormalizeText.addEventListener('click', normalizeWithAI);
  els.btnCopyNormalizePrompt.addEventListener('click', copyNormalizePrompt);
  els.btnPasteNormalize.addEventListener('click', openPasteNormalizeModal);
  els.btnPasteClipboardRaw.addEventListener('click', () => {
    pasteClipboardIntoRawIdeas().catch((err) => showToast(String(err), 'error'));
  });
  els.btnCopyNormalized.addEventListener('click', () => {
    navigator.clipboard.writeText(state.normalizedText || '')
      .then(() => showToast('Normalized text copied to clipboard', 'success'));
  });
  els.outputSearch.addEventListener('input', () => {
    state.outputSearch = els.outputSearch.value || '';
    if (state.processedData) renderOutput(state.processedData);
  });
  els.outputPriorityFilter.addEventListener('change', () => {
    state.outputPriority = els.outputPriorityFilter.value || 'all';
    if (state.processedData) renderOutput(state.processedData);
  });
  els.btnEditOutput.addEventListener('click', () => {
    toggleOutputEditMode().catch((err) => showToast(`Could not update output: ${err.message || err}`, 'error'));
  });

  els.btnClear.addEventListener('click', () => {
    if (!els.rawIdeas.value) return;
    if (confirm('Clear all raw ideas?')) {
      els.rawIdeas.value = '';
      updateWordCount();
      scheduleAutoSave();
    }
  });

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // New whiteboard
  els.btnNew.addEventListener('click', async () => {
    if (state.isDirty) {
      const saved = await autoSave();
      if (!saved) {
        showToast('Could not save the current whiteboard yet. Try again when the service is ready.', 'error');
        return;
      }
    }
    createNewWhiteboard();
  });

  // Open whiteboard modal
  els.btnOpen.addEventListener('click', openWhiteboardModal);
  els.btnHistory.addEventListener('click', openHistoryModal);
  els.btnStar.addEventListener('click', () => {
    toggleStarred().catch((err) => showToast(`Could not update star state: ${err.message || err}`, 'error'));
  });
  els.btnCloseModal.addEventListener('click', closeModal);
  els.modalOpen.addEventListener('click', (e) => {
    if (e.target === els.modalOpen) closeModal();
  });

  els.btnClosePasteJson.addEventListener('click', closePasteJsonModal);
  els.btnCancelPasteJson.addEventListener('click', closePasteJsonModal);
  els.btnApplyPasteJson.addEventListener('click', () => {
    applyPastedJson().catch((err) => showPasteJsonError(err.message || String(err)));
  });
  els.btnPasteFromClipboard.addEventListener('click', () => {
    pasteJsonFromClipboard().catch((err) => showPasteJsonError(err.message || String(err)));
  });
  els.modalPasteJson.addEventListener('click', (e) => {
    if (e.target === els.modalPasteJson) closePasteJsonModal();
  });
  els.btnClosePasteNormalize.addEventListener('click', closePasteNormalizeModal);
  els.btnCancelPasteNormalize.addEventListener('click', closePasteNormalizeModal);
  els.btnApplyPasteNormalize.addEventListener('click', () => {
    applyPastedNormalize().catch((err) => showPasteNormalizeError(err.message || String(err)));
  });
  els.btnPasteNormalizeClipboard.addEventListener('click', () => {
    pasteNormalizeFromClipboard().catch((err) => showPasteNormalizeError(err.message || String(err)));
  });
  els.modalPasteNormalize.addEventListener('click', (e) => {
    if (e.target === els.modalPasteNormalize) closePasteNormalizeModal();
  });
  els.btnCloseHistory.addEventListener('click', closeHistoryModal);
  els.btnCloseHistoryFooter.addEventListener('click', closeHistoryModal);
  els.modalHistory.addEventListener('click', (e) => {
    if (e.target === els.modalHistory) closeHistoryModal();
  });

  // Export dropdown
  els.btnExport.addEventListener('click', (e) => {
    e.stopPropagation();
    els.exportMenu.classList.toggle('show');
  });
  document.addEventListener('click', () => els.exportMenu.classList.remove('show'));
  document.querySelectorAll('.dropdown-item').forEach((item) => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      exportWhiteboard(item.dataset.format);
      els.exportMenu.classList.remove('show');
    });
  });

  // Sync
  els.btnSync.addEventListener('click', syncToCloud);
  els.btnSyncObsidian.addEventListener('click', syncToObsidian);

  // Copy output
  els.btnCopyOutput.addEventListener('click', () => {
    navigator.clipboard.writeText(els.outputContent.innerText)
      .then(() => showToast('Copied to clipboard', 'success'));
  });

  // Settings
  els.btnSettings.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // Theme toggle
  els.btnTheme.addEventListener('click', () => {
    toggleTheme().catch((err) => console.warn('[editor] theme toggle failed:', err));
  });

  // Mindmap controls
  els.btnFitScreen.addEventListener('click', () => {
    state.mindmapRenderer?.fitToScreen();
    updateZoomDisplay();
  });
  els.mindmapColorMode.addEventListener('change', () => {
    state.mindmapColorMode = els.mindmapColorMode.value || 'category';
    if (state.currentWhiteboard) {
      state.currentWhiteboard = {
        ...state.currentWhiteboard,
        mindmapColorMode: state.mindmapColorMode,
      };
    }
    if (state.processedData) {
      renderMindmap(state.processedData, els.wbTitle.value);
      saveCurrentWhiteboard().catch((err) => console.warn('[editor] mindmap color mode save failed:', err));
    }
  });

  els.btnZoomIn.addEventListener('click', () => {
    if (!state.mindmapRenderer) return;
    const r = state.mindmapRenderer;
    r.zoom = Math.min(3, r.zoom * 1.2);
    r.g.setAttribute('transform', `translate(${r.panX},${r.panY}) scale(${r.zoom})`);
    updateZoomDisplay();
  });

  els.btnZoomOut.addEventListener('click', () => {
    if (!state.mindmapRenderer) return;
    const r = state.mindmapRenderer;
    r.zoom = Math.max(0.2, r.zoom / 1.2);
    r.g.setAttribute('transform', `translate(${r.panX},${r.panY}) scale(${r.zoom})`);
    updateZoomDisplay();
  });

  els.btnExportSVG.addEventListener('click', () => {
    if (!state.mindmapRenderer) return;
    const svg = state.mindmapRenderer.exportAsSVG();
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindmap-${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  });

  els.btnExportPNG.addEventListener('click', async () => {
    if (!state.mindmapRenderer) return;
    const png = await state.mindmapRenderer.exportAsPNG();
    const a = document.createElement('a');
    a.href = png;
    a.download = `mindmap-${Date.now()}.png`;
    a.click();
  });

  els.btnCloseDetail.addEventListener('click', () => {
    els.nodeDetail.hidden = true;
  });

  // System theme change
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', async (e) => {
    const settings = await sendMsg(MSG.GET_SETTINGS);
    const pref = settings?.theme || localStorage.getItem(THEME_PREF_KEY);
    if (pref === 'system') {
      state.settings = settings || state.settings;
      applyTheme(e.matches ? 'dark' : 'light');
    }
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      saveCurrentWhiteboard().then((saved) => {
        if (saved) {
          state.isDirty = false;
          showToast('Saved', 'success');
        } else {
          showToast('Could not save yet. Try again when the service is ready.', 'warning');
        }
      });
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!els.btnProcess.disabled) processWithAI();
    }
    if (e.key === 'Escape') {
      if (!els.modalOpen.hidden) closeModal();
      if (!els.modalPasteJson.hidden) closePasteJsonModal();
      if (!els.modalPasteNormalize.hidden) closePasteNormalizeModal();
      if (!els.modalHistory.hidden) closeHistoryModal();
      if (!els.nodeDetail.hidden) els.nodeDetail.hidden = true;
    }
  });
}

// ── Start ──────────────────────────────────────────────────────────────
init().catch((err) => {
  console.error('[editor] init failed:', err);
  showToast('Initialization error. Try reloading.', 'error', 8000);
});
