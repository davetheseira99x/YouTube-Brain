chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitForTabComplete(tabId, timeoutMs = 45000) {
  const existing = await chrome.tabs.get(tabId).catch(() => null);
  if (existing?.status === 'complete') return existing;

  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error('YouTube Watch Later took too long to load.'));
    }, timeoutMs);

    const listener = (id, info, tab) => {
      if (id !== tabId || info.status !== 'complete' || settled) return;
      settled = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(listener);
      resolve(tab);
    };
    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function importWatchLater() {
  // Always use a temporary background tab so syncing never reorders or scrolls a Watch Later tab the user already has open.
  const tab = await chrome.tabs.create({url: 'https://www.youtube.com/playlist?list=WL', active: false});

  try {
    await waitForTabComplete(tab.id);
    await sleep(1800);
    const loaded = await chrome.tabs.get(tab.id);
    if (!(loaded.url || '').includes('youtube.com/playlist') || !(loaded.url || '').includes('list=WL')) {
      throw new Error('Could not open your Watch Later playlist. Make sure you are signed in to YouTube in this Chrome profile.');
    }

    // Explicit injection handles extension reloads consistently. The content script guards against double registration.
    await chrome.scripting.executeScript({target: {tabId: tab.id}, files: ['watchlater.js']}).catch(() => {});
    await sleep(400);

    const result = await chrome.tabs.sendMessage(tab.id, {type: 'YT_BRAIN_SCRAPE_WATCH_LATER'});
    if (!result?.ok) throw new Error(result?.error || 'Watch Later import failed.');
    return result;
  } finally {
    if (tab?.id) await chrome.tabs.remove(tab.id).catch(() => {});
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'YT_BRAIN_IMPORT_WATCH_LATER') return;
  importWatchLater()
    .then(sendResponse)
    .catch(error => sendResponse({ok: false, error: error?.message || String(error)}));
  return true;
});
