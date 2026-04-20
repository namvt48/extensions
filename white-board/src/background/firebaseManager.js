import { logger } from '../utils/logger.js';

const FIREBASE_REQUEST_TIMEOUT_MS = 5000;

/**
 * Firebase REST API manager (no SDK needed)
 */
export class FirebaseManager {
  constructor(config) {
    this.config = config;
    this.authToken = null;
    this.userId = null;
    this.tokenExpiry = null;
  }

  get baseUrl() {
    return `https://firestore.googleapis.com/v1/projects/${this.config?.projectId}/databases/(default)/documents`;
  }

  get authUrl() {
    return `https://identitytoolkit.googleapis.com/v1`;
  }

  isConfigured() {
    return !!(this.config?.projectId && this.config?.apiKey);
  }

  isTokenValid() {
    return this.authToken && this.tokenExpiry && Date.now() < this.tokenExpiry;
  }

  // Sign in with email/password
  async signInWithEmail(email, password) {
    if (!this.isConfigured()) throw new Error('Firebase not configured');

    const response = await fetch(
      `${this.authUrl}/accounts:signInWithPassword?key=${this.config.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      }
    );

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error?.message || 'Sign in failed');
    }

    const data = await response.json();
    this.authToken = data.idToken;
    this.userId = data.localId;
    this.tokenExpiry = Date.now() + parseInt(data.expiresIn) * 1000;
    return { userId: this.userId, email: data.email };
  }

  signOut() {
    this.authToken = null;
    this.userId = null;
    this.tokenExpiry = null;
  }

  // Firestore helpers
  toFirestoreDoc(obj) {
    const fields = {};
    for (const [key, val] of Object.entries(obj)) {
      fields[key] = this.toFirestoreValue(val);
    }
    return { fields };
  }

  toFirestoreValue(val) {
    if (val === null || val === undefined) return { nullValue: null };
    if (typeof val === 'boolean') return { booleanValue: val };
    if (typeof val === 'number') return { integerValue: String(val) };
    if (typeof val === 'string') return { stringValue: val };
    if (val instanceof Date) return { timestampValue: val.toISOString() };
    if (Array.isArray(val)) {
      return { arrayValue: { values: val.map((v) => this.toFirestoreValue(v)) } };
    }
    if (typeof val === 'object') {
      const mapFields = {};
      for (const [k, v] of Object.entries(val)) {
        mapFields[k] = this.toFirestoreValue(v);
      }
      return { mapValue: { fields: mapFields } };
    }
    return { stringValue: String(val) };
  }

  fromFirestoreValue(val) {
    if (!val) return null;
    if ('nullValue' in val) return null;
    if ('booleanValue' in val) return val.booleanValue;
    if ('integerValue' in val) return parseInt(val.integerValue);
    if ('doubleValue' in val) return val.doubleValue;
    if ('stringValue' in val) return val.stringValue;
    if ('timestampValue' in val) return val.timestampValue;
    if ('arrayValue' in val) {
      return (val.arrayValue.values || []).map((v) => this.fromFirestoreValue(v));
    }
    if ('mapValue' in val) {
      const obj = {};
      for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
        obj[k] = this.fromFirestoreValue(v);
      }
      return obj;
    }
    return null;
  }

  fromFirestoreDoc(doc) {
    if (!doc?.fields) return null;
    const obj = {};
    for (const [key, val] of Object.entries(doc.fields)) {
      obj[key] = this.fromFirestoreValue(val);
    }
    return obj;
  }

  async request(path, method = 'GET', body = null) {
    if (!this.isTokenValid()) {
      throw new Error('Not authenticated. Please sign in.');
    }

    const url = `${this.baseUrl}/${path}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FIREBASE_REQUEST_TIMEOUT_MS);
    const options = {
      method,
      headers: {
        'Authorization': `Bearer ${this.authToken}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    };

    if (body) options.body = JSON.stringify(body);

    let response;
    try {
      response = await fetch(url, options);
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error('Firestore request timed out');
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error?.message || `Firestore error: ${response.status}`);
    }

    if (response.status === 204) return null;
    return response.json();
  }

  // CRUD operations
  async saveWhiteboard(whiteboard) {
    if (!this.isConfigured() || !this.userId) return null;

    const path = `users/${this.userId}/whiteboards/${whiteboard.id}`;
    const doc = this.toFirestoreDoc({
      ...whiteboard,
      updatedAt: new Date().toISOString(),
    });

    const result = await this.request(path, 'PATCH', doc);
    logger.info('Whiteboard saved to Firebase', { id: whiteboard.id });
    return result;
  }

  async getWhiteboard(whiteboardId) {
    if (!this.isConfigured() || !this.userId) return null;
    const path = `users/${this.userId}/whiteboards/${whiteboardId}`;
    const doc = await this.request(path);
    return this.fromFirestoreDoc(doc);
  }

  async listWhiteboards() {
    if (!this.isConfigured() || !this.userId) return [];
    const path = `users/${this.userId}/whiteboards`;
    const result = await this.request(path);
    if (!result?.documents) return [];
    return result.documents.map((doc) => ({
      id: doc.name.split('/').pop(),
      ...this.fromFirestoreDoc(doc),
    }));
  }

  async deleteWhiteboard(whiteboardId) {
    if (!this.isConfigured() || !this.userId) return;
    const path = `users/${this.userId}/whiteboards/${whiteboardId}`;
    await this.request(path, 'DELETE');
    logger.info('Whiteboard deleted from Firebase', { id: whiteboardId });
  }
}
