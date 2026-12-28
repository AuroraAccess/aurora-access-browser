// ============================================================================
// background.js — Service Worker для Asset Extractor DevTools Extension (MV3).
//
// Выполняет сетевые запросы от лица расширения с правами <all_urls>:
// в отличие от панелей DevTools, background service worker в MV3 не блокируется
// CORS-политикой страницы при загрузке внешних .map файлов и исходников.
// ============================================================================

'use strict';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Only our own extension pages may ask for a fetch, and only http(s) —
  // file:/chrome:/data: URLs must never become a local-file read gadget.
  if (!sender || sender.id !== chrome.runtime.id) {
    sendResponse({ ok: false, error: 'unauthorized sender' });
    return false;
  }
  if (message && message.type === 'fetchUrl' && typeof message.url === 'string') {
    let parsed;
    try {
      parsed = new URL(message.url);
    } catch (_) {
      sendResponse({ ok: false, error: 'invalid url' });
      return false;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      sendResponse({ ok: false, error: 'unsupported scheme' });
      return false;
    }
    const url = message.url;
    fetch(url)
      .then(async (response) => {
        if (!response.ok) {
          sendResponse({ ok: false, status: response.status, statusText: response.statusText });
          return;
        }
        const text = await response.text();
        sendResponse({ ok: true, text });
      })
      .catch((err) => {
        sendResponse({ ok: false, error: err.message || String(err) });
      });
    return true; // Держит порт открытым для асинхронного sendResponse
  }
});
