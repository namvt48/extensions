/**
 * Content Script
 * Injected into ChatGPT, Claude, and Gemini pages.
 * Exposes window.__chatExporter API for the popup to call.
 */

(function () {
  'use strict';

  if (window.__chatExporter) return;

  // ─── Platform Detection ────────────────────────────
  function detectPlatform() {
    const host = window.location.hostname;
    if (host.includes('openai.com') || host.includes('chatgpt.com')) return 'ChatGPT';
    if (host.includes('claude.ai')) return 'Claude';
    if (host.includes('gemini.google.com')) return 'Gemini';
    return 'Unknown';
  }

  // ─── Asset collector (reset per extraction) ────────
  // Shared mutable state used by DOM traversal functions
  let _assets = { images: [], files: [] };

  function resetAssets() {
    _assets = { images: [], files: [] };
  }

  function collectImage(src, alt) {
    if (!src) return;
    // Skip tiny icons/avatars (data URIs under 200 chars, SVG icons, 1px tracking)
    if (src.startsWith('data:') && src.length < 200) return;
    if (src.includes('/favicon') || src.includes('/icon')) return;
    if (_assets.images.some(i => i.src === src)) return; // deduplicate
    const ext = guessImageExt(src);
    const index = _assets.images.length + 1;
    _assets.images.push({ src, alt: alt || 'image', localName: `image-${String(index).padStart(3, '0')}${ext}` });
  }

  function collectFile(href, label) {
    if (!href || href === '#') return;
    if (_assets.files.some(f => f.href === href)) return;
    const filename = decodeURIComponent(href.split('/').pop().split('?')[0]) || label || 'attachment';
    _assets.files.push({ href, label: label || filename, filename });
  }

  function guessImageExt(src) {
    if (src.startsWith('data:image/png')) return '.png';
    if (src.startsWith('data:image/jpeg') || src.startsWith('data:image/jpg')) return '.jpg';
    if (src.startsWith('data:image/gif')) return '.gif';
    if (src.startsWith('data:image/webp')) return '.webp';
    const m = src.match(/\.(png|jpe?g|gif|webp|svg|bmp|avif)(\?|$)/i);
    if (m) return '.' + m[1].toLowerCase().replace('jpeg', 'jpg');
    return '.png'; // default
  }

  // File extension whitelist for attachment detection
  const FILE_EXTS = /\.(pdf|docx?|xlsx?|pptx?|csv|txt|json|zip|tar|gz|py|js|ts|java|cpp|c|md|xml|yaml|yml)(\?|$)/i;

  // ─── Main extraction ───────────────────────────────
  function extractConversation() {
    resetAssets();
    const platform = detectPlatform();
    try {
      let conv;
      switch (platform) {
        case 'ChatGPT': conv = extractChatGPT(); break;
        case 'Claude':  conv = extractClaude();  break;
        case 'Gemini':  conv = extractGemini();  break;
        default: return null;
      }
      // Attach collected assets
      conv.images = _assets.images;
      conv.files  = _assets.files;
      conv.messageCount = conv.messages.length;
      return conv;
    } catch (err) {
      console.error('[ChatExporter] Extraction error:', err);
      return null;
    }
  }

  // ─── ChatGPT ───────────────────────────────────────
  function extractChatGPT() {
    return {
      title:     extractChatGPTTitle(),
      model:     extractChatGPTModel(),
      platform:  'ChatGPT',
      messages:  extractChatGPTMessages(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function extractChatGPTTitle() {
    const sidebar = document.querySelector('nav [class*="active"] a span, nav [aria-current="page"] span');
    if (sidebar?.textContent.trim()) return sidebar.textContent.trim();
    const t = document.title.replace(' - ChatGPT', '').replace('ChatGPT', '').trim();
    return t || 'ChatGPT Conversation';
  }

  function extractChatGPTModel() {
    const btn = document.querySelector('[data-testid="model-switcher-dropdown-button"] span:first-child')
      || document.querySelector('button[id*="model"] span')
      || document.querySelector('[class*="model-switcher"]');
    return btn?.textContent.trim() || 'ChatGPT';
  }

  function extractChatGPTMessages() {
    const messages = [];
    const articles = document.querySelectorAll('article[data-testid^="conversation-turn"]');
    if (articles.length > 0) {
      articles.forEach(article => {
        const roleAttr = article.querySelector('[data-message-author-role]');
        const role = roleAttr ? normalizeRole(roleAttr.getAttribute('data-message-author-role')) : 'user';
        const contentEl = article.querySelector('.whitespace-pre-wrap, [class*="prose"], [class*="markdown"]')
          || article.querySelector('[data-message-id]');
        const content = contentEl ? domToMarkdown(contentEl) : article.innerText.trim();
        if (content.trim()) messages.push({ role, content: content.trim() });
      });
      return messages;
    }
    // Fallback
    document.querySelectorAll('[data-message-author-role]').forEach(el => {
      const role = normalizeRole(el.getAttribute('data-message-author-role'));
      const content = domToMarkdown(el).trim();
      if (content) messages.push({ role, content });
    });
    return messages;
  }

  // ─── Claude ────────────────────────────────────────
  function extractClaude() {
    return {
      title:     extractClaudeTitle(),
      model:     extractClaudeModel(),
      platform:  'Claude',
      messages:  extractClaudeMessages(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function extractClaudeTitle() {
    const el = document.querySelector('[data-testid="conversation-title"], h1[class*="title"], .conversation-title');
    if (el?.textContent.trim()) return el.textContent.trim();
    const t = document.title.replace(/ [-|] Claude.*/, '').trim();
    return t || 'Claude Conversation';
  }

  function extractClaudeModel() {
    const el = document.querySelector('[data-testid="model-selector"] button span, [class*="model-name"], button[data-testid*="model"]');
    return el?.textContent.trim() || 'Claude';
  }

  function extractClaudeMessages() {
    const messages = [];
    const humanTurns = document.querySelectorAll(
      '[data-testid="human-turn"], [class*="HumanTurn"], [class*="human-turn"], [data-testid="user-message"]'
    );
    const aiTurns = document.querySelectorAll(
      '[data-testid="ai-turn"], [class*="AITurn"], [class*="ai-turn"], [data-testid="assistant-message"]'
    );
    if (humanTurns.length + aiTurns.length > 0) {
      const allTurns = [
        ...Array.from(humanTurns).map(el => ({ el, role: 'user' })),
        ...Array.from(aiTurns).map(el => ({ el, role: 'assistant' }))
      ].sort((a, b) => {
        const pos = a.el.compareDocumentPosition(b.el);
        return pos & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
      });
      allTurns.forEach(({ el, role }) => {
        const content = domToMarkdown(el).trim();
        if (content) messages.push({ role, content });
      });
      return messages;
    }
    // Fallback
    document.querySelectorAll('.prose, [class*="prose-"], [class*="message-content"]').forEach((el, idx) => {
      const content = domToMarkdown(el).trim();
      if (content) messages.push({ role: idx % 2 === 0 ? 'user' : 'assistant', content });
    });
    return messages;
  }

  // ─── Gemini ────────────────────────────────────────
  function extractGemini() {
    return {
      title:     extractGeminiTitle(),
      model:     extractGeminiModel(),
      platform:  'Gemini',
      messages:  extractGeminiMessages(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function extractGeminiTitle() {
    const t = document.title.replace(/ - Gemini.*/, '').replace('Gemini', '').trim();
    return t || 'Gemini Conversation';
  }

  function extractGeminiModel() {
    const el = document.querySelector('[data-model-name], [aria-label*="Gemini"] span, bard-mode-switcher');
    return el?.textContent.trim() || el?.getAttribute('data-model-name') || 'Gemini';
  }

  function extractGeminiMessages() {
    const messages = [];
    const turns = document.querySelectorAll('user-query, model-response, [class*="user-query"], [class*="model-response"]');
    if (turns.length > 0) {
      turns.forEach(el => {
        const isUser = el.tagName === 'USER-QUERY' || (el.className || '').includes('user-query');
        const content = domToMarkdown(el).trim();
        if (content) messages.push({ role: isUser ? 'user' : 'assistant', content });
      });
      return messages;
    }
    document.querySelectorAll('.query-text, .response-content, [class*="message"]').forEach((el, idx) => {
      const content = el.innerText?.trim();
      if (content) messages.push({ role: idx % 2 === 0 ? 'user' : 'assistant', content });
    });
    return messages;
  }

  // ─── DOM → Markdown (also collects assets) ─────────
  function domToMarkdown(root) {
    return nodeToMd(root).replace(/\n{3,}/g, '\n\n').trim();
  }

  function nodeToMd(node) {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) return node.textContent;
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();
    const style = window.getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden') return '';

    // Code block
    if (tag === 'pre') {
      const code = node.querySelector('code');
      const langClass = (code || node).className || '';
      const langMatch = langClass.match(/language-(\w+)/);
      const lang = langMatch ? langMatch[1] : '';
      const text = (code || node).textContent;
      return '\n```' + lang + '\n' + text.trimEnd() + '\n```\n';
    }
    if (tag === 'code' && node.closest('pre')) return node.textContent;
    if (tag === 'code') return '`' + node.textContent + '`';

    if (/^h([1-6])$/.test(tag)) {
      return '\n' + '#'.repeat(parseInt(tag[1])) + ' ' + children(node) + '\n';
    }
    if (tag === 'p')  return '\n' + children(node) + '\n';
    if (tag === 'br') return '\n';
    if (tag === 'hr') return '\n---\n';

    if (tag === 'strong' || tag === 'b') return '**' + children(node) + '**';
    if (tag === 'em'     || tag === 'i') return '*'  + children(node) + '*';
    if (tag === 's'      || tag === 'del') return '~~' + children(node) + '~~';

    if (tag === 'a') {
      const href = node.getAttribute('href') || '';
      const text = children(node).trim();
      if (!href || href === '#') return text;
      // Collect file attachments
      if (node.hasAttribute('download') || FILE_EXTS.test(href)) {
        collectFile(href, text);
        return `[${text || href}](${href})`;
      }
      return text ? `[${text}](${href})` : href;
    }

    if (tag === 'img') {
      const src  = node.src || node.getAttribute('src') || '';
      const alt  = node.alt || node.getAttribute('alt') || 'image';
      collectImage(src, alt);
      // Use a placeholder that will be rewritten after image download
      const asset = _assets.images.find(i => i.src === src);
      const localRef = asset ? `./images/${asset.localName}` : src;
      return `![${alt}](${localRef})`;
    }

    if (tag === 'ul') {
      return '\n' + Array.from(node.querySelectorAll(':scope > li'))
        .map(li => '- ' + children(li).trim()).join('\n') + '\n';
    }
    if (tag === 'ol') {
      return '\n' + Array.from(node.querySelectorAll(':scope > li'))
        .map((li, i) => `${i + 1}. ` + children(li).trim()).join('\n') + '\n';
    }
    if (tag === 'li') return children(node);

    if (tag === 'blockquote') {
      return '\n' + children(node).trim().split('\n').map(l => '> ' + l).join('\n') + '\n';
    }

    if (tag === 'table') return tableToMd(node);
    if (['thead','tbody','tfoot','tr','th','td'].includes(tag)) return children(node);
    if (['svg','script','style','noscript','iframe','button'].includes(tag)) return '';

    return children(node);
  }

  function children(node) {
    let r = '';
    node.childNodes.forEach(c => { r += nodeToMd(c); });
    return r;
  }

  function tableToMd(table) {
    const rows = Array.from(table.querySelectorAll('tr'));
    if (!rows.length) return '';
    const data = rows.map(row =>
      Array.from(row.querySelectorAll('th, td')).map(c => c.textContent.trim().replace(/\|/g, '\\|'))
    );
    const cols = Math.max(...data.map(r => r.length));
    const pad  = row => { while (row.length < cols) row.push(''); return '| ' + row.join(' | ') + ' |'; };
    const sep  = '| ' + Array(cols).fill('---').join(' | ') + ' |';
    const hasH = !!table.querySelector('thead th');
    if (hasH && data.length > 1) {
      const [h, ...body] = data;
      return '\n' + pad(h) + '\n' + sep + '\n' + body.map(pad).join('\n') + '\n';
    }
    const [first, ...rest] = data;
    return '\n' + pad(first) + '\n' + sep + '\n' + rest.map(pad).join('\n') + '\n';
  }

  function normalizeRole(role) {
    if (!role) return 'user';
    const r = role.toLowerCase();
    if (r.includes('user') || r.includes('human')) return 'user';
    if (r.includes('assistant') || r.includes('ai') || r.includes('bot') || r.includes('model')) return 'assistant';
    return r;
  }

  // ─── Check if conversation content is ready ────────
  // Used by popup to poll after tab navigation
  function isConversationReady() {
    const platform = detectPlatform();
    switch (platform) {
      case 'ChatGPT':
        return !!document.querySelector(
          'article[data-testid^="conversation-turn"], [data-message-author-role]'
        );
      case 'Claude':
        return !!(
          document.querySelector('[data-testid="human-turn"], [data-testid="ai-turn"]') ||
          document.querySelector('[class*="HumanTurn"], [class*="AITurn"]') ||
          document.querySelector('.prose')
        );
      case 'Gemini':
        return !!(
          document.querySelector('user-query, model-response') ||
          document.querySelector('.query-text, .response-content')
        );
      default:
        return false;
    }
  }

  // ─── Conversation list from sidebar ────────────────
  function extractConversationList() {
    const platform = detectPlatform();
    switch (platform) {
      case 'ChatGPT': return extractChatGPTList();
      case 'Claude':  return extractClaudeList();
      case 'Gemini':  return extractGeminiList();
      default:        return [];
    }
  }

  function extractChatGPTList() {
    // ChatGPT sidebar links: /c/{id}
    const links = document.querySelectorAll('nav a[href^="/c/"], nav a[href*="/conversation/"]');
    return Array.from(links).map(a => ({
      id:    a.pathname.split('/').pop(),
      title: a.querySelector('span, div')?.textContent.trim() || a.textContent.trim() || 'Untitled',
      url:   a.href  // already absolute
    })).filter(item => item.id && item.url);
  }

  function extractClaudeList() {
    const links = document.querySelectorAll('a[href*="/chat/"]');
    return Array.from(links).map(a => ({
      id:    a.pathname.split('/').pop(),
      title: a.querySelector('p, span, div')?.textContent.trim() || a.textContent.trim() || 'Untitled',
      url:   a.href
    })).filter(item => item.id && item.url);
  }

  function extractGeminiList() {
    const links = document.querySelectorAll('a[href*="/app/"]');
    return Array.from(links).map(a => ({
      id:    a.href.split('/').pop(),
      title: a.textContent.trim() || 'Untitled',
      url:   a.href
    })).filter(item => item.id && item.url);
  }

  // ─── Expose API ────────────────────────────────────
  window.__chatExporter = {
    extractConversation,
    extractConversationList,
    isConversationReady,
    detectPlatform
  };

  console.log('[ChatExporter] Content script ready on', detectPlatform());
})();
