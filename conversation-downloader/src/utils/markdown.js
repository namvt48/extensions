/**
 * Markdown Generation Utilities
 */

/**
 * Generate a complete Markdown file content from conversation data
 * @param {Object} conversation - Conversation data from parser
 * @param {Object} settings - User settings
 * @returns {string} Full Markdown string
 */
function generateMarkdown(conversation, settings = {}) {
  const {
    title = 'Untitled Conversation',
    model = 'Unknown',
    platform = 'Unknown',
    messages = [],
    messageCount = messages.length,
    createdAt = new Date().toISOString(),
    updatedAt = new Date().toISOString()
  } = conversation;

  const includeMetadata = settings.includeMetadata !== false;

  let md = '';

  // YAML frontmatter
  if (includeMetadata) {
    md += '---\n';
    md += `title: ${escapeYamlValue(title)}\n`;
    md += `model: ${escapeYamlValue(model)}\n`;
    md += `platform: ${escapeYamlValue(platform)}\n`;
    md += `created_at: ${createdAt}\n`;
    md += `updated_at: ${updatedAt}\n`;
    md += `message_count: ${messageCount}\n`;
    md += '---\n\n';
  }

  // Title
  md += `# ${title}\n\n`;

  // Details section
  if (includeMetadata) {
    md += '## Thông tin chi tiết\n\n';
    md += `- **Mô hình:** ${model}\n`;
    md += `- **Nền tảng:** ${platform}\n`;
    md += `- **Bắt đầu:** ${formatDate(createdAt)}\n`;
    md += `- **Cập nhật lần cuối:** ${formatDate(updatedAt)}\n`;
    md += `- **Tổng tin nhắn:** ${messageCount}\n\n`;
    md += '---\n\n';
  }

  // Conversation content
  md += '## Nội dung hội thoại\n\n';

  messages.forEach((msg, index) => {
    const roleLabel = msg.role === 'user' ? 'User' : 'Assistant';
    md += `### ${index + 1}. ${roleLabel}\n\n`;
    md += formatMessageContent(msg.content) + '\n\n';
  });

  return md;
}

/**
 * Format message content - ensure proper Markdown spacing
 * @param {string} content
 * @returns {string}
 */
function formatMessageContent(content) {
  if (!content) return '_[Empty message]_';
  // Normalize multiple blank lines to max 2
  return content.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Generate a filename-safe slug from conversation title + date
 * @param {string} title
 * @param {string} dateStr
 * @param {string} format - 'timestamp_title' | 'title' | 'timestamp'
 * @returns {string}
 */
function generateFilename(title, dateStr, format = 'timestamp_title') {
  const date = dateStr ? new Date(dateStr) : new Date();
  const datePrefix = formatDateForFilename(date);
  const slug = slugify(title);

  switch (format) {
    case 'title':
      return slug + '.md';
    case 'timestamp':
      return datePrefix + '.md';
    case 'timestamp_title':
    default:
      return datePrefix + '_' + slug + '.md';
  }
}

/**
 * Escape a YAML scalar value (simple single-line)
 */
function escapeYamlValue(val) {
  if (typeof val !== 'string') return String(val);
  // Quote if contains special YAML chars
  if (/[:{}[\],&*#?|<>=!%@`]/.test(val) || val.includes('"') || val.includes("'")) {
    return '"' + val.replace(/"/g, '\\"') + '"';
  }
  return val;
}

/**
 * Format ISO date string to human-readable
 */
function formatDate(isoStr) {
  try {
    const d = new Date(isoStr);
    return d.toLocaleString('vi-VN', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  } catch {
    return isoStr;
  }
}

/**
 * Format date for filename: YYYY-MM-DD
 */
function formatDateForFilename(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Convert a string to a filename-safe slug
 */
function slugify(text) {
  if (!text) return 'untitled';
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove diacritics
    .replace(/đ/g, 'd').replace(/Đ/g, 'd')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-')
    .slice(0, 80)
    || 'untitled';
}
