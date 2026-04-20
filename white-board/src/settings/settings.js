import { MSG, DEFAULT_SETTINGS } from '../utils/constants.js';

const $ = (id) => document.getElementById(id);
const GEMINI_MODEL_ENDPOINTS = {
  'gemini-2.0-flash': 'gemini-2.0-flash',
  'gemini-2.0-flash-thinking': 'gemini-2.0-flash-thinking-exp-01-21',
  'gemini-1.5-pro': 'gemini-1.5-pro',
  'gemini-1.5-flash': 'gemini-1.5-flash',
};
const DEEPSEEK_MODEL_ENDPOINTS = {
  'deepseek-chat': 'deepseek-chat',
  'deepseek-reasoner': 'deepseek-reasoner',
};

let settings = { ...DEFAULT_SETTINGS };

async function init() {
  // Bind events first — form must be interactive even if SW is slow
  bindEvents();

  settings = await loadSettings();
  applyTheme(resolveTheme(settings.theme));
  localStorage.setItem('themePreference', settings.theme || 'system');
  populateForm();
  await updateAccountUI();
}

async function loadSettings() {
  const saved = await sendMsg(MSG.GET_SETTINGS);
  return { ...DEFAULT_SETTINGS, ...(saved || {}) };
}

function resolveTheme(pref) {
  if (pref === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return pref || 'light';
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('themeResolved', theme);
}

function populateForm() {
  // AI provider
  const provider = settings.aiProvider || 'claude';
  setValue('aiProvider', provider);
  setActiveProvider(provider);

  // Claude
  setValue('claudeApiKey', settings.claudeApiKey || '');
  setValue('aiModel', settings.aiModel || 'claude-sonnet-4-6');

  // Gemini
  setValue('geminiApiKey', settings.geminiApiKey || '');
  setValue('geminiModel', settings.geminiModel || 'gemini-2.0-flash');

  // DeepSeek
  setValue('deepseekApiKey', settings.deepseekApiKey || '');
  setValue('deepseekModel', settings.deepseekModel || 'deepseek-chat');

  // Firebase
  const fb = settings.firebaseConfig || {};
  setValue('fbApiKey', fb.apiKey || '');
  setValue('fbAuthDomain', fb.authDomain || '');
  setValue('fbProjectId', fb.projectId || '');
  setValue('fbStorageBucket', fb.storageBucket || '');
  setValue('fbMessagingSenderId', fb.messagingSenderId || '');
  setValue('fbAppId', fb.appId || '');

  // Obsidian
  setChecked('obsidianEnabled', settings.obsidianEnabled || false);
  setValue('obsidianToken', settings.obsidianToken || '');
  setValue('obsidianPort', settings.obsidianPort || 27123);

  // Appearance
  const themeInput = document.querySelector(`input[name="theme"][value="${settings.theme || 'system'}"]`);
  if (themeInput) themeInput.checked = true;
  setValue('autoSaveInterval', String(settings.autoSaveInterval || 30000));

  // Obsidian fields opacity
  $('obsidianFields').style.opacity = settings.obsidianEnabled ? '1' : '0.5';
}

function setActiveProvider(provider) {
  // Update tabs
  document.querySelectorAll('.provider-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.provider === provider);
  });
  // Show/hide config cards
  $('claudeConfig').hidden = provider !== 'claude';
  $('geminiConfig').hidden = provider !== 'gemini';
  $('deepseekConfig').hidden = provider !== 'deepseek';
  setValue('aiProvider', provider);
}

async function updateAccountUI() {
  const user = await sendMsg(MSG.GET_USER);
  if (user) {
    $('accountLoggedOut').hidden = true;
    $('accountLoggedIn').hidden = false;
    $('userName').textContent = user.displayName || user.email || 'User';
    $('userEmail').textContent = user.email || '';
  } else {
    $('accountLoggedOut').hidden = false;
    $('accountLoggedIn').hidden = true;
  }
}

function collectSettings() {
  const firebaseConfig = {
    apiKey: getValue('fbApiKey'),
    authDomain: getValue('fbAuthDomain'),
    projectId: getValue('fbProjectId'),
    storageBucket: getValue('fbStorageBucket'),
    messagingSenderId: getValue('fbMessagingSenderId'),
    appId: getValue('fbAppId'),
  };
  const hasFirebase = firebaseConfig.projectId && firebaseConfig.apiKey;

  return {
    ...settings,
    aiProvider: getValue('aiProvider') || 'claude',
    claudeApiKey: getValue('claudeApiKey'),
    aiModel: getValue('aiModel') || 'claude-sonnet-4-6',
    geminiApiKey: getValue('geminiApiKey'),
    geminiModel: getValue('geminiModel') || 'gemini-2.0-flash',
    deepseekApiKey: getValue('deepseekApiKey'),
    deepseekModel: getValue('deepseekModel') || 'deepseek-chat',
    firebaseConfig: hasFirebase ? firebaseConfig : null,
    obsidianEnabled: getChecked('obsidianEnabled'),
    obsidianToken: getValue('obsidianToken'),
    obsidianPort: parseInt(getValue('obsidianPort')) || 27123,
    theme: document.querySelector('input[name="theme"]:checked')?.value || 'system',
    autoSaveInterval: parseInt(getValue('autoSaveInterval')) || 30000,
  };
}

async function saveSettings() {
  const newSettings = collectSettings();
  try {
    const savedSettings = await sendMsgOrThrow(MSG.SAVE_SETTINGS, newSettings);
    settings = { ...DEFAULT_SETTINGS, ...(savedSettings || newSettings) };

    // Apply theme immediately
    applyTheme(resolveTheme(settings.theme));
    localStorage.setItem('themePreference', settings.theme || 'system');

    $('saveStatus').textContent = '✅ Saved!';
    setTimeout(() => { $('saveStatus').textContent = ''; }, 3000);
    showToast('Settings saved', 'success');
  } catch (e) {
    showToast(`Failed to save: ${e}`, 'error');
  }
}

function bindEvents() {
  // Nav links
  document.querySelectorAll('.nav-link').forEach((link) => {
    link.addEventListener('click', () => {
      document.querySelectorAll('.nav-link').forEach((l) => l.classList.remove('active'));
      document.querySelectorAll('.settings-section').forEach((s) => s.classList.remove('active'));
      link.classList.add('active');
      const section = $(`section-${link.dataset.section}`);
      if (section) section.classList.add('active');
    });
  });

  // Provider tabs
  document.querySelectorAll('.provider-tab').forEach((tab) => {
    tab.addEventListener('click', () => setActiveProvider(tab.dataset.provider));
  });

  // Toggle API key visibility — Claude
  $('btnToggleKey').addEventListener('click', () => {
    const input = $('claudeApiKey');
    input.type = input.type === 'password' ? 'text' : 'password';
    $('btnToggleKey').textContent = input.type === 'password' ? '👁' : '🙈';
  });

  // Toggle API key visibility — Gemini
  $('btnToggleGeminiKey')?.addEventListener('click', () => {
    const input = $('geminiApiKey');
    input.type = input.type === 'password' ? 'text' : 'password';
    $('btnToggleGeminiKey').textContent = input.type === 'password' ? '👁' : '🙈';
  });

  $('btnToggleDeepSeekKey')?.addEventListener('click', () => {
    const input = $('deepseekApiKey');
    input.type = input.type === 'password' ? 'text' : 'password';
    $('btnToggleDeepSeekKey').textContent = input.type === 'password' ? '👁' : '🙈';
  });

  $('btnToggleObsToken').addEventListener('click', () => {
    const input = $('obsidianToken');
    input.type = input.type === 'password' ? 'text' : 'password';
    $('btnToggleObsToken').textContent = input.type === 'password' ? '👁' : '🙈';
  });

  // Test AI
  $('btnTestAI').addEventListener('click', async () => {
    const key = getValue('claudeApiKey');
    if (!key) {
      showTestResult('aiTestResult', false, 'Please enter an API key first');
      return;
    }

    $('btnTestAI').disabled = true;
    $('btnTestAI').textContent = 'Testing...';
    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': key,
          'content-type': 'application/json',
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: getValue('aiModel') || 'claude-sonnet-4-6',
          max_tokens: 10,
          messages: [{ role: 'user', content: 'Hello' }],
        }),
      });
      if (response.ok) {
        showTestResult('aiTestResult', true, '✅ API key is valid!');
      } else {
        const err = await response.json();
        showTestResult('aiTestResult', false, `❌ ${err.error?.message || 'Invalid API key'}`);
      }
    } catch (e) {
      showTestResult('aiTestResult', false, `❌ Connection failed: ${e.message}`);
    } finally {
      $('btnTestAI').disabled = false;
      $('btnTestAI').textContent = 'Test Claude';
    }
  });

  // Test Firebase
  $('btnTestFirebase').addEventListener('click', async () => {
    const projectId = getValue('fbProjectId');
    const apiKey = getValue('fbApiKey');
    if (!projectId || !apiKey) {
      showTestResult('firebaseTestResult', false, 'Please fill in Project ID and API Key');
      return;
    }
    try {
      const response = await fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents?key=${apiKey}`
      );
      if (response.ok || response.status === 403) {
        showTestResult('firebaseTestResult', true, '✅ Firebase project is accessible');
      } else {
        showTestResult('firebaseTestResult', false, `❌ Firebase error: ${response.status}`);
      }
    } catch (e) {
      showTestResult('firebaseTestResult', false, `❌ ${e.message}`);
    }
  });

  // Test Gemini
  $('btnTestGemini')?.addEventListener('click', async () => {
    const key = getValue('geminiApiKey');
    const model = GEMINI_MODEL_ENDPOINTS[getValue('geminiModel')] || getValue('geminiModel') || 'gemini-2.0-flash';
    if (!key) {
      showTestResult('geminiTestResult', false, 'Please enter a Gemini API key first');
      return;
    }
    $('btnTestGemini').disabled = true;
    $('btnTestGemini').textContent = 'Testing...';
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Say "ok" in one word.' }] }],
          generationConfig: { maxOutputTokens: 5 },
        }),
      });
      if (response.ok) {
        showTestResult('geminiTestResult', true, '✅ Gemini API key is valid!');
      } else {
        const err = await response.json();
        showTestResult('geminiTestResult', false, `❌ ${err.error?.message || 'Invalid API key'}`);
      }
    } catch (e) {
      showTestResult('geminiTestResult', false, `❌ Connection failed: ${e.message}`);
    } finally {
      $('btnTestGemini').disabled = false;
      $('btnTestGemini').textContent = 'Test Gemini';
    }
  });

  // Test DeepSeek
  $('btnTestDeepSeek')?.addEventListener('click', async () => {
    const key = getValue('deepseekApiKey');
    const model = DEEPSEEK_MODEL_ENDPOINTS[getValue('deepseekModel')] || getValue('deepseekModel') || 'deepseek-chat';
    if (!key) {
      showTestResult('deepseekTestResult', false, 'Please enter a DeepSeek API key first');
      return;
    }
    $('btnTestDeepSeek').disabled = true;
    $('btnTestDeepSeek').textContent = 'Testing...';
    try {
      const response = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          max_tokens: 16,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'Return valid json only. {"status":"ok"}' },
            { role: 'user', content: 'Return json with a status field.' },
          ],
        }),
      });
      if (response.ok) {
        showTestResult('deepseekTestResult', true, '✅ DeepSeek API key is valid!');
      } else {
        const err = await response.json().catch(() => ({}));
        showTestResult('deepseekTestResult', false, `❌ ${err.error?.message || 'Invalid DeepSeek API key'}`);
      }
    } catch (e) {
      showTestResult('deepseekTestResult', false, `❌ Connection failed: ${e.message}`);
    } finally {
      $('btnTestDeepSeek').disabled = false;
      $('btnTestDeepSeek').textContent = 'Test DeepSeek';
    }
  });

  // Test Obsidian
  $('btnTestObsidian').addEventListener('click', async () => {
    const token = getValue('obsidianToken');
    const port = parseInt(getValue('obsidianPort')) || 27123;
    if (!token) {
      showTestResult('obsidianTestResult', false, 'Please enter your API token');
      return;
    }
    try {
      const result = await sendMsg(MSG.TEST_OBSIDIAN, { token, port });
      if (result?.connected) {
        showTestResult('obsidianTestResult', true, '✅ Obsidian is connected!');
      } else {
        showTestResult('obsidianTestResult', false, '❌ Cannot connect. Is Obsidian running with Local REST API plugin?');
      }
    } catch (e) {
      showTestResult('obsidianTestResult', false, `❌ ${e}`);
    }
  });

  // Obsidian toggle
  $('obsidianEnabled').addEventListener('change', () => {
    $('obsidianFields').style.opacity = $('obsidianEnabled').checked ? '1' : '0.5';
  });

  // Account
  $('btnSignIn').addEventListener('click', async () => {
    const email = getValue('authEmail');
    const password = getValue('authPassword');
    if (!email || !password) {
      showTestResult('authError', false, 'Please enter email and password');
      return;
    }
    try {
      $('btnSignIn').disabled = true;
      $('btnSignIn').textContent = 'Signing in...';
      await sendMsgOrThrow(MSG.SIGN_IN, { method: 'email', email, password });
      $('authError').hidden = true;
      showToast('Signed in successfully', 'success');
      await updateAccountUI();
    } catch (e) {
      showTestResult('authError', false, `❌ ${e}`);
    } finally {
      $('btnSignIn').disabled = false;
      $('btnSignIn').textContent = 'Sign In';
    }
  });

  $('btnSignOut').addEventListener('click', async () => {
    await sendMsg(MSG.SIGN_OUT);
    $('authError').hidden = true;
    showToast('Signed out', 'info');
    await updateAccountUI();
  });

  // Theme preview
  document.querySelectorAll('input[name="theme"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      applyTheme(resolveTheme(radio.value));
    });
  });

  // Save
  $('btnSave').addEventListener('click', saveSettings);

  // Keyboard shortcut
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      saveSettings();
    }
  });
}

// Helpers
function getValue(id) {
  return $(id)?.value || '';
}

function setValue(id, val) {
  const el = $(id);
  if (el) el.value = val;
}

function getChecked(id) {
  return $(id)?.checked || false;
}

function setChecked(id, val) {
  const el = $(id);
  if (el) el.checked = val;
}

function showTestResult(id, success, msg) {
  const el = $(id);
  if (!el) return;
  el.hidden = false;
  el.className = `test-result ${success ? 'success' : 'error'}`;
  el.textContent = msg;
}

/**
 * Safe version — always resolves, returns null on error.
 * Use for reads: GET_SETTINGS, GET_USER, LIST_WHITEBOARDS.
 */
function sendMsg(type, payload = {}) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ type, payload }, (response) => {
        if (chrome.runtime.lastError) { resolve(null); return; }
        resolve(response?.success ? response.data : null);
      });
    } catch { resolve(null); }
  });
}

/**
 * Throwing version — rejects on error.
 * Use for user-triggered actions: SIGN_IN, SAVE_SETTINGS, TEST_OBSIDIAN.
 */
function sendMsgOrThrow(type, payload = {}) {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage({ type, payload }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message)); return;
        }
        if (response?.success) resolve(response.data);
        else reject(new Error(response?.error || 'Unknown error'));
      });
    } catch (e) { reject(e); }
  });
}

function showToast(message, type = 'info') {
  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type] || ''}</span><span>${message}</span>`;
  $('toastContainer').appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

init().catch(console.error);
