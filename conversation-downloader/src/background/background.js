/**
 * Background Service Worker (Manifest V3)
 * Handles long-running tasks and cross-tab messaging
 */

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') {
    console.log('[ChatExporter] Extension installed.');
    // Set default settings
    chrome.storage.local.set({
      settings: {
        includeMetadata: true,
        filenameFormat: 'timestamp_title',
        imageHandling: 'link',
        theme: 'auto',
        autoClearHistory: 'never',
        notificationSound: true
      },
      downloadHistory: []
    });
  }
});

// Forward messages between popup and content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'DOWNLOAD_COMPLETE') {
    // Could trigger badge or notification here
    chrome.action.setBadgeText({ text: '✓' });
    chrome.action.setBadgeBackgroundColor({ color: '#10b981' });
    setTimeout(() => chrome.action.setBadgeText({ text: '' }), 3000);
  }
  return false;
});

// Clear badge when popup opens
chrome.action.onClicked.addListener(() => {
  chrome.action.setBadgeText({ text: '' });
});
