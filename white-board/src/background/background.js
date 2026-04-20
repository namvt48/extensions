// Static imports only — dynamic import() inside SW is unreliable in MV3
import { MSG, STATUS, DEFAULT_SETTINGS, STORES, AI_PROVIDERS } from '../utils/constants.js';
import { logger } from '../utils/logger.js';
import { storage } from '../utils/storage.js';
import { generateMarkdown, generateJSON, generateTextSummary } from '../utils/markdown.js';
import { ClaudeAIProcessor } from './aiProcessor.js';
import { GeminiAIProcessor } from './geminiProcessor.js';
import { DeepSeekAIProcessor } from './deepseekProcessor.js';
import { FirebaseManager } from './firebaseManager.js';
import { ObsidianSyncManager } from './obsidianSync.js';

// ── State ──────────────────────────────────────────────────────────────
let currentUser = null;
let firebaseManager = null;
let obsidianManager = null;

// ── Init ───────────────────────────────────────────────────────────────
async function init() {
  try {
    logger.info('Background service worker starting...');
    const settings = await getSettings();
    await initFirebase(settings);
    initObsidian(settings);
    logger.info('Background ready');
  } catch (err) {
    // Don't let init failure prevent message handling
    logger.error('Background init error (non-fatal):', err.message);
  }
}

async function getSettings() {
  const saved = await storage.getChromeLocal('settings');
  return { ...DEFAULT_SETTINGS, ...(saved || {}) };
}

async function initFirebase(settings) {
  firebaseManager = null;
  currentUser = null;

  if (!settings.firebaseConfig) {
    await storage.removeChromeLocal('firebaseSession');
    return;
  }

  try {
    firebaseManager = new FirebaseManager(settings.firebaseConfig);
    const session = await storage.getChromeLocal('firebaseSession');
    if (session?.authToken && session.tokenExpiry > Date.now()) {
      firebaseManager.authToken = session.authToken;
      firebaseManager.userId = session.userId;
      firebaseManager.tokenExpiry = session.tokenExpiry;
      currentUser = session.user;
    } else {
      await storage.removeChromeLocal('firebaseSession');
    }
  } catch (err) {
    logger.warn('Firebase init failed:', err.message);
  }
}

function initObsidian(settings) {
  if (settings.obsidianEnabled && settings.obsidianToken) {
    obsidianManager = new ObsidianSyncManager(settings.obsidianToken, settings.obsidianPort);
  } else {
    obsidianManager = null;
  }
}

// ── Message handler ────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message)
    .then((result) => sendResponse({ success: true, data: result }))
    .catch((error) => {
      logger.error(`[${message?.type}] handler error:`, error.message);
      sendResponse({ success: false, error: error.message });
    });
  return true; // Keep channel open for async response
});

async function handleMessage(message) {
  if (!message?.type) throw new Error('Missing message type');
  const { type, payload = {} } = message;

  switch (type) {
    case MSG.PROCESS_IDEAS:      return processIdeas(payload);
    case MSG.NORMALIZE_IDEAS:    return normalizeIdeas(payload);
    case MSG.SAVE_WHITEBOARD:    return saveWhiteboard(payload);
    case MSG.LOAD_WHITEBOARD:    return loadWhiteboard(payload.id);
    case MSG.LIST_WHITEBOARDS:   return listWhiteboards();
    case MSG.DELETE_WHITEBOARD:  return deleteWhiteboard(payload.id);
    case MSG.SYNC_FIREBASE:      return syncToFirebase(payload.whiteboardId);
    case MSG.SYNC_OBSIDIAN:      return syncToObsidian(payload.whiteboardId);
    case MSG.SIGN_IN:            return signIn(payload);
    case MSG.SIGN_OUT:           return signOut();
    case MSG.GET_USER:           return currentUser;
    case MSG.TEST_OBSIDIAN:      return testObsidianConnection(payload);
    case MSG.EXPORT_WHITEBOARD:  return exportWhiteboard(payload.id, payload.format);
    case MSG.EXPORT_WEEKLY_REVIEW: return exportWeeklyReview(payload);
    case MSG.GET_SETTINGS:       return getSettings();
    case MSG.SAVE_SETTINGS:      return saveSettings(payload);
    default:
      throw new Error(`Unknown message type: ${type}`);
  }
}

// ── Core operations ────────────────────────────────────────────────────
async function processIdeas({ rawIdeas, whiteboardId }) {
  const settings = await getSettings();
  const ai = createAIProcessor(settings);

  await updateWhiteboardStatus(whiteboardId, STATUS.PROCESSING);

  try {
    const processedData = await ai.processIdeas(rawIdeas);

    const whiteboard = await storage.get(STORES.WHITEBOARDS, whiteboardId);
    if (whiteboard) {
      const updated = {
        ...whiteboard,
        processedData,
        status: STATUS.COMPLETED,
        updatedAt: new Date().toISOString(),
      };
      await storage.set(STORES.WHITEBOARDS, updated);

      // Fire-and-forget auto-syncs
      if (firebaseManager?.isConfigured() && firebaseManager.isTokenValid()) {
        firebaseManager.saveWhiteboard(updated).catch((e) =>
          logger.warn('Firebase auto-sync failed:', e.message)
        );
      }
      if (obsidianManager && settings.obsidianEnabled) {
        obsidianManager.syncWhiteboard(updated).catch((e) =>
          logger.warn('Obsidian auto-sync failed:', e.message)
        );
      }
    }

    return processedData;
  } catch (error) {
    await updateWhiteboardStatus(whiteboardId, STATUS.ERROR);
    throw error;
  }
}

function createAIProcessor(settings) {
  const provider = settings.aiProvider || AI_PROVIDERS.CLAUDE;

  if (provider === AI_PROVIDERS.GEMINI) {
    if (!settings.geminiApiKey) {
      throw new Error('Gemini API key not set. Please configure it in Settings (⚙️).');
    }
    return new GeminiAIProcessor(settings.geminiApiKey, settings.geminiModel);
  }

  if (provider === AI_PROVIDERS.DEEPSEEK) {
    if (!settings.deepseekApiKey) {
      throw new Error('DeepSeek API key not set. Please configure it in Settings (⚙️).');
    }
    return new DeepSeekAIProcessor(settings.deepseekApiKey, settings.deepseekModel);
  }

  if (!settings.claudeApiKey) {
    throw new Error('Claude API key not set. Please configure it in Settings (⚙️).');
  }
  return new ClaudeAIProcessor(settings.claudeApiKey, settings.aiModel);
}

async function normalizeIdeas({ rawIdeas, whiteboardId }) {
  const settings = await getSettings();
  const ai = createAIProcessor(settings);

  await updateWhiteboardStatus(whiteboardId, STATUS.PROCESSING);

  try {
    const normalizedText = await ai.normalizeIdeas(rawIdeas);

    const whiteboard = await storage.get(STORES.WHITEBOARDS, whiteboardId);
    if (whiteboard) {
      const updated = {
        ...whiteboard,
        normalizedText,
        status: STATUS.COMPLETED,
        updatedAt: new Date().toISOString(),
      };
      await storage.set(STORES.WHITEBOARDS, updated);

      if (firebaseManager?.isConfigured() && firebaseManager.isTokenValid()) {
        firebaseManager.saveWhiteboard(updated).catch((e) =>
          logger.warn('Firebase auto-sync failed:', e.message)
        );
      }
    }

    return normalizedText;
  } catch (error) {
    await updateWhiteboardStatus(whiteboardId, STATUS.ERROR);
    throw error;
  }
}

async function updateWhiteboardStatus(id, status) {
  if (!id) return;
  const wb = await storage.get(STORES.WHITEBOARDS, id);
  if (wb) await storage.set(STORES.WHITEBOARDS, { ...wb, status });
}

function whiteboardTimestamp(whiteboard) {
  const raw = whiteboard?.updatedAt || whiteboard?.createdAt || 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function sortWhiteboards(list) {
  return [...(list || [])].sort((a, b) => {
    const starDelta = Number(Boolean(b?.starred)) - Number(Boolean(a?.starred));
    if (starDelta !== 0) return starDelta;
    return whiteboardTimestamp(b) - whiteboardTimestamp(a);
  });
}

async function mergeLocalAndRemoteWhiteboards(local, remote) {
  const merged = new Map();
  const localById = new Map();
  const syncBackToLocal = [];

  for (const whiteboard of local || []) {
    if (!whiteboard?.id) continue;
    merged.set(whiteboard.id, whiteboard);
    localById.set(whiteboard.id, whiteboard);
  }

  for (const whiteboard of remote || []) {
    if (!whiteboard?.id) continue;

    const existing = merged.get(whiteboard.id);
    const useRemote = !existing || whiteboardTimestamp(whiteboard) > whiteboardTimestamp(existing);
    if (useRemote) {
      merged.set(whiteboard.id, whiteboard);
    }

    const localVersion = localById.get(whiteboard.id);
    if (!localVersion || whiteboardTimestamp(whiteboard) > whiteboardTimestamp(localVersion)) {
      syncBackToLocal.push(storage.set(STORES.WHITEBOARDS, whiteboard));
    }
  }

  if (syncBackToLocal.length > 0) {
    await Promise.allSettled(syncBackToLocal);
  }

  return sortWhiteboards([...merged.values()]);
}

async function saveWhiteboard(whiteboard) {
  if (!whiteboard?.id) throw new Error('Whiteboard missing id');
  const now = new Date().toISOString();
  const existing = await storage.get(STORES.WHITEBOARDS, whiteboard.id);
  const toSave = {
    ...whiteboard,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  await storage.set(STORES.WHITEBOARDS, toSave);

  if (firebaseManager?.isConfigured() && firebaseManager.isTokenValid()) {
    firebaseManager.saveWhiteboard(toSave).catch((e) =>
      logger.warn('Firebase auto-sync failed:', e.message)
    );
  }

  return toSave;
}

async function loadWhiteboard(id) {
  if (!id) return null;
  const local = await storage.get(STORES.WHITEBOARDS, id);
  if (local) return local;

  // Fallback: try Firebase
  if (firebaseManager?.isConfigured() && firebaseManager.isTokenValid()) {
    try {
      const remote = await firebaseManager.getWhiteboard(id);
      if (remote) {
        await storage.set(STORES.WHITEBOARDS, remote);
        return remote;
      }
    } catch (e) {
      logger.warn('Firebase load failed:', e.message);
    }
  }
  return null;
}

async function listWhiteboards() {
  const local = sortWhiteboards(await storage.getAll(STORES.WHITEBOARDS));

  if (!firebaseManager?.isConfigured() || !firebaseManager.isTokenValid()) {
    return local;
  }

  try {
    const remote = await firebaseManager.listWhiteboards();
    return await mergeLocalAndRemoteWhiteboards(local, remote);
  } catch (e) {
    logger.warn('Firebase list failed:', e.message);
    return local;
  }
}

async function deleteWhiteboard(id) {
  if (!id) throw new Error('Missing id');
  await storage.delete(STORES.WHITEBOARDS, id);
  if (firebaseManager?.isConfigured() && firebaseManager.isTokenValid()) {
    firebaseManager.deleteWhiteboard(id).catch((e) =>
      logger.warn('Firebase delete failed:', e.message)
    );
  }
  return { deleted: true };
}

async function syncToFirebase(whiteboardId) {
  if (!firebaseManager?.isConfigured()) throw new Error('Firebase not configured. Set it up in Settings.');
  if (!firebaseManager.isTokenValid()) throw new Error('Not signed in to Firebase. Sign in via Settings → Account.');

  const whiteboard = await storage.get(STORES.WHITEBOARDS, whiteboardId);
  if (!whiteboard) throw new Error('Whiteboard not found');

  await firebaseManager.saveWhiteboard(whiteboard);
  return { synced: true, timestamp: new Date().toISOString() };
}

async function syncToObsidian(whiteboardId) {
  if (!obsidianManager) throw new Error('Obsidian sync not configured. Enable it in Settings.');

  const whiteboard = await storage.get(STORES.WHITEBOARDS, whiteboardId);
  if (!whiteboard) throw new Error('Whiteboard not found');

  return obsidianManager.syncWhiteboard(whiteboard);
}

async function signIn(payload) {
  if (!firebaseManager) throw new Error('Firebase not configured. Add your Firebase config in Settings.');
  if (payload.method && payload.method !== 'email') {
    throw new Error('Only email sign-in is supported in this version.');
  }
  if (!payload.email || !payload.password) {
    throw new Error('Email and password are required.');
  }

  const user = await firebaseManager.signInWithEmail(payload.email, payload.password);

  currentUser = user;
  await storage.setChromeLocal('firebaseSession', {
    authToken: firebaseManager.authToken,
    userId: firebaseManager.userId,
    tokenExpiry: firebaseManager.tokenExpiry,
    user,
  });
  return user;
}

async function signOut() {
  if (firebaseManager) firebaseManager.signOut();
  currentUser = null;
  await storage.removeChromeLocal('firebaseSession');
  return { signedOut: true };
}

async function testObsidianConnection({ token, port }) {
  const manager = new ObsidianSyncManager(token, port || 27123);
  const connected = await manager.testConnection();
  return { connected };
}

async function exportWhiteboard(id, format) {
  const whiteboard = await storage.get(STORES.WHITEBOARDS, id);
  if (!whiteboard) throw new Error('Whiteboard not found');

  const safeName = (whiteboard.title || 'whiteboard')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .substring(0, 60) || 'whiteboard';

  switch (format) {
    case 'markdown':
      return { content: generateMarkdown(whiteboard), filename: `${safeName}.md` };
    case 'json':
      return { content: generateJSON(whiteboard), filename: `${safeName}.json` };
    case 'text':
      return { content: generateTextSummary(whiteboard), filename: `${safeName}.txt` };
    default:
      throw new Error(`Unknown format: ${format}. Use markdown, json, or text.`);
  }
}

async function exportWeeklyReview({ days = 7 } = {}) {
  const list = sortWhiteboards(await storage.getAll(STORES.WHITEBOARDS));
  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  const recent = list.filter((whiteboard) => whiteboardTimestamp(whiteboard) >= since);

  if (!recent.length) {
    throw new Error(`No whiteboards updated in the last ${days} days.`);
  }

  const lines = [
    '# Weekly Review',
    '',
    `Window: last ${days} days`,
    `Generated: ${new Date().toLocaleString()}`,
    '',
    '## Overview',
    '',
    `- Whiteboards reviewed: ${recent.length}`,
    `- Starred boards: ${recent.filter((whiteboard) => whiteboard.starred).length}`,
    '',
    '## Boards',
    '',
  ];

  recent.forEach((whiteboard, index) => {
    const ideaCount = (whiteboard.processedData?.categories || []).reduce((sum, cat) => sum + (cat.ideas || []).length, 0);
    const insights = (whiteboard.processedData?.insights || []).slice(0, 3);
    lines.push(`### ${index + 1}. ${whiteboard.title || 'Untitled'}`);
    lines.push('');
    lines.push(`- Updated: ${whiteboard.updatedAt || whiteboard.createdAt || 'Unknown'}`);
    lines.push(`- Ideas: ${ideaCount}`);
    lines.push(`- Status: ${whiteboard.status || 'draft'}`);
    if (insights.length) {
      lines.push('- Key insights:');
      insights.forEach((insight) => lines.push(`  - ${insight}`));
    }
    if (whiteboard.normalizedText) {
      lines.push('- Normalized notes preview:');
      lines.push(`  ${whiteboard.normalizedText.split('\n').slice(0, 4).join(' ').slice(0, 220)}`);
    }
    lines.push('');
  });

  return {
    content: lines.join('\n'),
    filename: `weekly-review-${new Date().toISOString().slice(0, 10)}.md`,
  };
}

async function saveSettings(newSettings) {
  const mergedSettings = { ...DEFAULT_SETTINGS, ...(newSettings || {}) };
  await storage.setChromeLocal('settings', mergedSettings);
  // Reinitialize managers with new settings
  await initFirebase(mergedSettings);
  initObsidian(mergedSettings);
  return mergedSettings;
}

// ── Start ──────────────────────────────────────────────────────────────
init();
