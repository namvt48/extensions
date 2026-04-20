/**
 * Platform Detection & Conversation Parsing Utilities
 */

/**
 * Detect which AI platform the current page is on
 * @returns {string} Platform name: 'ChatGPT' | 'Claude' | 'Gemini' | 'Unknown'
 */
function detectPlatform() {
  const url = window.location.hostname;
  if (url.includes('openai.com') || url.includes('chatgpt.com')) return 'ChatGPT';
  if (url.includes('claude.ai')) return 'Claude';
  if (url.includes('gemini.google.com')) return 'Gemini';
  return 'Unknown';
}

/**
 * Extract conversation data from the current page
 * @returns {Object|null} Conversation data or null if extraction fails
 */
function extractConversation() {
  const platform = detectPlatform();
  try {
    switch (platform) {
      case 'ChatGPT': return extractChatGPT();
      case 'Claude': return extractClaude();
      case 'Gemini': return extractGemini();
      default: throw new Error('Unsupported platform: ' + platform);
    }
  } catch (err) {
    console.error('[ChatExporter] Extraction error:', err);
    return null;
  }
}

// ─────────────────────────────────────────────
// ChatGPT
// ─────────────────────────────────────────────

function extractChatGPT() {
  const title = extractChatGPTTitle();
  const model = extractChatGPTModel();
  const messages = extractChatGPTMessages();

  return {
    title,
    model,
    platform: 'ChatGPT',
    messages,
    messageCount: messages.length,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function extractChatGPTTitle() {
  // Try page title first
  const pageTitle = document.title;
  if (pageTitle && pageTitle !== 'ChatGPT') {
    return pageTitle.replace(' - ChatGPT', '').trim();
  }
  // Try sidebar active item
  const activeConv = document.querySelector('[data-testid="conversation-title"]')
    || document.querySelector('nav a.bg-token-sidebar-surface-secondary span')
    || document.querySelector('nav li.active a span');
  if (activeConv) return activeConv.textContent.trim();
  return 'ChatGPT Conversation';
}

function extractChatGPTModel() {
  // Try model selector button
  const modelBtn = document.querySelector('[data-testid="model-switcher-dropdown-button"]')
    || document.querySelector('button[aria-haspopup="menu"] span')
    || document.querySelector('.model-switcher span');
  if (modelBtn) {
    const text = modelBtn.textContent.trim();
    if (text) return text;
  }
  return 'ChatGPT';
}

function extractChatGPTMessages() {
  const messages = [];

  // Primary selector for messages
  const articleEls = document.querySelectorAll('article[data-testid^="conversation-turn"]');
  if (articleEls.length > 0) {
    articleEls.forEach((article, index) => {
      const roleEl = article.querySelector('[data-message-author-role]');
      const role = roleEl ? roleEl.getAttribute('data-message-author-role') : (index % 2 === 0 ? 'user' : 'assistant');
      const contentEl = article.querySelector('.whitespace-pre-wrap, .markdown, [class*="prose"]');
      const content = contentEl ? parseContentElement(contentEl) : article.textContent.trim();
      if (content) messages.push({ role: normalizeRole(role), content });
    });
    return messages;
  }

  // Fallback: generic message groups
  const groups = document.querySelectorAll('[class*="group"]');
  groups.forEach((group, index) => {
    const text = group.textContent.trim();
    if (text.length > 0 && !group.querySelector('[class*="group"]')) {
      const role = index % 2 === 0 ? 'user' : 'assistant';
      messages.push({ role, content: text });
    }
  });

  return messages;
}

// ─────────────────────────────────────────────
// Claude
// ─────────────────────────────────────────────

function extractClaude() {
  const title = extractClaudeTitle();
  const model = extractClaudeModel();
  const messages = extractClaudeMessages();

  return {
    title,
    model,
    platform: 'Claude',
    messages,
    messageCount: messages.length,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function extractClaudeTitle() {
  const titleEl = document.querySelector('[data-testid="conversation-title"]')
    || document.querySelector('.conversation-title')
    || document.querySelector('h1');
  if (titleEl) return titleEl.textContent.trim();
  const pageTitle = document.title;
  if (pageTitle && pageTitle !== 'Claude') return pageTitle.replace(' - Claude', '').replace(' | Claude', '').trim();
  return 'Claude Conversation';
}

function extractClaudeModel() {
  const modelEl = document.querySelector('[data-testid="model-selector"]')
    || document.querySelector('[class*="model-name"]')
    || document.querySelector('button[aria-label*="model"]');
  if (modelEl) return modelEl.textContent.trim();
  return 'Claude';
}

function extractClaudeMessages() {
  const messages = [];

  // Human messages
  const humanMsgEls = document.querySelectorAll(
    '[data-testid="human-turn"], .human-turn, [class*="HumanTurn"], [class*="human-message"]'
  );
  // AI messages
  const aiMsgEls = document.querySelectorAll(
    '[data-testid="ai-turn"], .ai-turn, [class*="AITurn"], [class*="assistant-message"]'
  );

  if (humanMsgEls.length > 0 || aiMsgEls.length > 0) {
    // Interleave based on DOM order
    const allMsgEls = Array.from(document.querySelectorAll(
      '[data-testid="human-turn"], [data-testid="ai-turn"], .human-turn, .ai-turn, [class*="HumanTurn"], [class*="AITurn"]'
    ));
    allMsgEls.forEach(el => {
      const isHuman = el.matches('[data-testid="human-turn"], .human-turn, [class*="HumanTurn"]');
      const role = isHuman ? 'user' : 'assistant';
      const content = parseContentElement(el);
      if (content) messages.push({ role, content });
    });
    if (messages.length > 0) return messages;
  }

  // Fallback: prose containers
  const proseEls = document.querySelectorAll('.prose, [class*="prose"]');
  proseEls.forEach((el, idx) => {
    const content = parseContentElement(el);
    if (content) messages.push({ role: idx % 2 === 0 ? 'user' : 'assistant', content });
  });

  return messages;
}

// ─────────────────────────────────────────────
// Gemini
// ─────────────────────────────────────────────

function extractGemini() {
  const title = extractGeminiTitle();
  const model = extractGeminiModel();
  const messages = extractGeminiMessages();

  return {
    title,
    model,
    platform: 'Gemini',
    messages,
    messageCount: messages.length,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function extractGeminiTitle() {
  const pageTitle = document.title;
  if (pageTitle && pageTitle !== 'Gemini') return pageTitle.replace(' - Gemini', '').trim();
  const titleEl = document.querySelector('h1, [class*="conversation-title"]');
  if (titleEl) return titleEl.textContent.trim();
  return 'Gemini Conversation';
}

function extractGeminiModel() {
  const modelEl = document.querySelector('[data-model-name], [aria-label*="Gemini"]')
    || document.querySelector('[class*="model-selector"] span')
    || document.querySelector('bard-mode-switcher');
  if (modelEl) return modelEl.textContent.trim() || modelEl.getAttribute('data-model-name') || 'Gemini';
  return 'Gemini';
}

function extractGeminiMessages() {
  const messages = [];

  const turnEls = document.querySelectorAll(
    'user-query, model-response, [class*="user-query"], [class*="model-response"], .query-text, .response-content'
  );

  if (turnEls.length > 0) {
    turnEls.forEach(el => {
      const isUser = el.tagName === 'USER-QUERY' || el.className.includes('user-query') || el.className.includes('query-text');
      const role = isUser ? 'user' : 'assistant';
      const content = parseContentElement(el);
      if (content) messages.push({ role, content });
    });
    if (messages.length > 0) return messages;
  }

  // Fallback: conversation turns
  const conversationEls = document.querySelectorAll('.conversation-turn, [class*="turn"]');
  conversationEls.forEach((el, idx) => {
    const content = el.textContent.trim();
    if (content) messages.push({ role: idx % 2 === 0 ? 'user' : 'assistant', content });
  });

  return messages;
}

// ─────────────────────────────────────────────
// Helper: Parse content elements to Markdown
// ─────────────────────────────────────────────

/**
 * Convert a DOM element to Markdown string
 * @param {Element} el
 * @returns {string}
 */
function parseContentElement(el) {
  if (!el) return '';
  return nodeToMarkdown(el).trim();
}

function nodeToMarkdown(node) {
  if (!node) return '';

  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const tag = node.tagName.toLowerCase();

  // Skip hidden elements
  if (node.style && node.style.display === 'none') return '';
  if (node.style && node.style.visibility === 'hidden') return '';

  // Code blocks
  if (tag === 'pre') {
    const codeEl = node.querySelector('code');
    const langEl = node.querySelector('[class*="language-"]');
    let lang = '';
    if (langEl) {
      const match = langEl.className.match(/language-(\w+)/);
      if (match) lang = match[1];
    } else if (codeEl) {
      const match = (codeEl.className || '').match(/language-(\w+)/);
      if (match) lang = match[1];
    }
    const code = codeEl ? codeEl.textContent : node.textContent;
    return '\n```' + lang + '\n' + code.trimEnd() + '\n```\n';
  }

  if (tag === 'code' && node.parentElement.tagName.toLowerCase() !== 'pre') {
    return '`' + node.textContent + '`';
  }

  // Headings
  if (/^h[1-6]$/.test(tag)) {
    const level = parseInt(tag[1]);
    const hashes = '#'.repeat(level);
    return '\n' + hashes + ' ' + childrenToMarkdown(node) + '\n';
  }

  // Paragraphs
  if (tag === 'p') {
    return '\n' + childrenToMarkdown(node) + '\n';
  }

  // Bold
  if (tag === 'strong' || tag === 'b') {
    return '**' + childrenToMarkdown(node) + '**';
  }

  // Italic
  if (tag === 'em' || tag === 'i') {
    return '*' + childrenToMarkdown(node) + '*';
  }

  // Strikethrough
  if (tag === 's' || tag === 'del' || tag === 'strike') {
    return '~~' + childrenToMarkdown(node) + '~~';
  }

  // Links
  if (tag === 'a') {
    const href = node.getAttribute('href') || '#';
    const text = childrenToMarkdown(node).trim();
    if (!text) return href;
    return '[' + text + '](' + href + ')';
  }

  // Images
  if (tag === 'img') {
    const src = node.getAttribute('src') || '';
    const alt = node.getAttribute('alt') || 'image';
    return '![' + alt + '](' + src + ')';
  }

  // Unordered lists
  if (tag === 'ul') {
    const items = Array.from(node.querySelectorAll(':scope > li'));
    return '\n' + items.map(li => '- ' + childrenToMarkdown(li).trim()).join('\n') + '\n';
  }

  // Ordered lists
  if (tag === 'ol') {
    const items = Array.from(node.querySelectorAll(':scope > li'));
    return '\n' + items.map((li, i) => (i + 1) + '. ' + childrenToMarkdown(li).trim()).join('\n') + '\n';
  }

  if (tag === 'li') {
    return childrenToMarkdown(node);
  }

  // Blockquotes
  if (tag === 'blockquote') {
    const inner = childrenToMarkdown(node).trim();
    return '\n' + inner.split('\n').map(line => '> ' + line).join('\n') + '\n';
  }

  // Horizontal rule
  if (tag === 'hr') {
    return '\n---\n';
  }

  // Line breaks
  if (tag === 'br') {
    return '\n';
  }

  // Tables
  if (tag === 'table') {
    return parseTable(node);
  }

  // Skip thead/tbody/tfoot tags (handled by table parser)
  if (['thead', 'tbody', 'tfoot', 'tr', 'th', 'td'].includes(tag)) {
    return childrenToMarkdown(node);
  }

  // Divs and other block elements
  if (['div', 'section', 'article', 'main', 'aside', 'header', 'footer', 'span'].includes(tag)) {
    return childrenToMarkdown(node);
  }

  // Default: render children
  return childrenToMarkdown(node);
}

function childrenToMarkdown(node) {
  let result = '';
  for (const child of node.childNodes) {
    result += nodeToMarkdown(child);
  }
  return result;
}

function parseTable(tableEl) {
  const rows = Array.from(tableEl.querySelectorAll('tr'));
  if (rows.length === 0) return '';

  const tableData = rows.map(row =>
    Array.from(row.querySelectorAll('th, td')).map(cell => cell.textContent.trim().replace(/\|/g, '\\|'))
  );

  if (tableData.length === 0) return '';

  const colCount = Math.max(...tableData.map(r => r.length));
  const padRow = (row) => {
    while (row.length < colCount) row.push('');
    return '| ' + row.join(' | ') + ' |';
  };

  const separator = '| ' + Array(colCount).fill('---').join(' | ') + ' |';
  const hasHeader = tableEl.querySelector('thead') || rows[0].querySelector('th');

  if (hasHeader) {
    const [header, ...body] = tableData;
    return '\n' + padRow(header) + '\n' + separator + '\n' + body.map(padRow).join('\n') + '\n';
  }

  const [first, ...rest] = tableData;
  return '\n' + padRow(first) + '\n' + separator + '\n' + rest.map(padRow).join('\n') + '\n';
}

function normalizeRole(role) {
  if (!role) return 'user';
  role = role.toLowerCase();
  if (role.includes('user') || role.includes('human')) return 'user';
  if (role.includes('assistant') || role.includes('ai') || role.includes('bot')) return 'assistant';
  return role;
}

/**
 * Extract list of all conversations from sidebar (for batch download)
 * @returns {Array<{id: string, title: string, url: string}>}
 */
function extractConversationList() {
  const platform = detectPlatform();
  switch (platform) {
    case 'ChatGPT': return extractChatGPTConversationList();
    case 'Claude': return extractClaudeConversationList();
    case 'Gemini': return extractGeminiConversationList();
    default: return [];
  }
}

function extractChatGPTConversationList() {
  const links = document.querySelectorAll('nav a[href^="/c/"], nav a[href*="/conversation/"]');
  return Array.from(links).map(a => ({
    id: a.href.split('/').pop(),
    title: a.textContent.trim() || 'Untitled',
    url: a.href
  }));
}

function extractClaudeConversationList() {
  const links = document.querySelectorAll('a[href*="/chat/"], a[href*="/conversation/"]');
  return Array.from(links).map(a => ({
    id: a.href.split('/').pop(),
    title: a.querySelector('span, p, div')?.textContent.trim() || a.textContent.trim() || 'Untitled',
    url: a.href
  }));
}

function extractGeminiConversationList() {
  const links = document.querySelectorAll('a[href*="/app/"], a[href*="/conversation/"]');
  return Array.from(links).map(a => ({
    id: a.href.split('/').pop(),
    title: a.textContent.trim() || 'Untitled',
    url: a.href
  }));
}
