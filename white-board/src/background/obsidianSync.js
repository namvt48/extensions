import { logger } from '../utils/logger.js';
import { generateMarkdown } from '../utils/markdown.js';

export class ObsidianSyncManager {
  constructor(token, port = 27123) {
    this.token = token;
    this.baseUrl = `http://localhost:${port}`;
  }

  get headers() {
    return {
      'Authorization': `Bearer ${this.token}`,
      'Content-Type': 'application/json',
    };
  }

  async testConnection() {
    try {
      const response = await fetch(`${this.baseUrl}/`, {
        method: 'GET',
        headers: this.headers,
      });
      return response.ok || response.status === 200;
    } catch {
      return false;
    }
  }

  async listFiles(folderPath = '') {
    const response = await fetch(`${this.baseUrl}/vault/${folderPath}`, {
      headers: this.headers,
    });
    if (!response.ok) throw new Error(`Obsidian API error: ${response.status}`);
    return response.json();
  }

  async readNote(filePath) {
    const response = await fetch(`${this.baseUrl}/vault/${encodeURIComponent(filePath)}`, {
      headers: this.headers,
    });
    if (!response.ok) throw new Error(`Cannot read note: ${response.status}`);
    return response.text();
  }

  async writeNote(filePath, content) {
    const response = await fetch(`${this.baseUrl}/vault/${encodeURIComponent(filePath)}`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'text/markdown',
      },
      body: content,
    });

    if (!response.ok) throw new Error(`Cannot write note: ${response.status}`);
    return true;
  }

  async noteExists(filePath) {
    try {
      const response = await fetch(`${this.baseUrl}/vault/${encodeURIComponent(filePath)}`, {
        method: 'HEAD',
        headers: this.headers,
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async syncWhiteboard(whiteboard) {
    const safeTitle = (whiteboard.title || 'Untitled')
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .substring(0, 50);

    const folderPath = 'Idea Organizer/Whiteboards';
    const filePath = `${folderPath}/${safeTitle}.md`;
    const content = generateMarkdown(whiteboard);

    await this.writeNote(filePath, content);
    logger.info('Synced to Obsidian', { filePath });

    return { filePath, syncedAt: new Date().toISOString() };
  }
}
