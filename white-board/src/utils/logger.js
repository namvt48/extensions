const isDev = true; // Set to false for production

export const logger = {
  log: (...args) => {
    if (isDev) console.log('[IdeaOrg]', ...args);
  },
  info: (...args) => {
    if (isDev) console.info('[IdeaOrg INFO]', ...args);
  },
  warn: (...args) => {
    console.warn('[IdeaOrg WARN]', ...args);
  },
  error: (...args) => {
    console.error('[IdeaOrg ERROR]', ...args);
  },
  group: (label) => {
    if (isDev) console.group(`[IdeaOrg] ${label}`);
  },
  groupEnd: () => {
    if (isDev) console.groupEnd();
  },
};
