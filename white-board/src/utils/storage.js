import { DB_NAME, DB_VERSION, STORES } from './constants.js';
import { logger } from './logger.js';

let dbInstance = null;

export async function getDB() {
  if (dbInstance) return dbInstance;

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      dbInstance = request.result;
      resolve(dbInstance);
    };

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORES.WHITEBOARDS)) {
        const wbStore = db.createObjectStore(STORES.WHITEBOARDS, { keyPath: 'id' });
        wbStore.createIndex('updatedAt', 'updatedAt', { unique: false });
        wbStore.createIndex('userId', 'userId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.IDEAS)) {
        const ideaStore = db.createObjectStore(STORES.IDEAS, { keyPath: 'id' });
        ideaStore.createIndex('whiteboardId', 'whiteboardId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.MINDMAPS)) {
        db.createObjectStore(STORES.MINDMAPS, { keyPath: 'whiteboardId' });
      }

      if (!db.objectStoreNames.contains(STORES.SYNC_QUEUE)) {
        const syncStore = db.createObjectStore(STORES.SYNC_QUEUE, { keyPath: 'id', autoIncrement: true });
        syncStore.createIndex('type', 'type', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.SETTINGS)) {
        db.createObjectStore(STORES.SETTINGS, { keyPath: 'key' });
      }

      logger.info('IndexedDB schema created/upgraded');
    };
  });
}

async function tx(storeName, mode, callback) {
  const db = await getDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    const request = callback(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export const storage = {
  async set(storeName, value) {
    return tx(storeName, 'readwrite', (store) => store.put(value));
  },

  async get(storeName, key) {
    return tx(storeName, 'readonly', (store) => store.get(key));
  },

  async delete(storeName, key) {
    return tx(storeName, 'readwrite', (store) => store.delete(key));
  },

  async getAll(storeName, indexName, query) {
    const db = await getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      let request;

      if (indexName) {
        const index = store.index(indexName);
        request = index.getAll(query);
      } else {
        request = store.getAll();
      }

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  async clear(storeName) {
    return tx(storeName, 'readwrite', (store) => store.clear());
  },

  // Chrome storage API wrappers
  async setChromeLocal(key, value) {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [key]: value }, resolve);
    });
  },

  async getChromeLocal(key) {
    return new Promise((resolve) => {
      chrome.storage.local.get(key, (result) => resolve(result[key]));
    });
  },

  async removeChromeLocal(key) {
    return new Promise((resolve) => {
      chrome.storage.local.remove(key, resolve);
    });
  },
};
