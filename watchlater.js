(() => {
  if (globalThis.__ytBrainWatchLaterLoaded) return;
  globalThis.__ytBrainWatchLaterLoaded = true;

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const visible = el => !!el && !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const clean = s => String(s || '').replace(/\s+/g, ' ').trim();

  function videoIdFromHref(href) {
    try {
      const u = new URL(href, location.origin);
      if (u.hostname.includes('youtu.be')) return u.pathname.slice(1);
      return u.searchParams.get('v');
    } catch { return null; }
  }

  function selectedLooksOldest() {
    const candidates = [...document.querySelectorAll('[aria-selected="true"], [aria-checked="true"], button, yt-button-shape button, [role="button"]')]
      .filter(visible);
    return candidates.some(el => /date\s+added.*oldest|oldest.*date\s+added/i.test(clean(el.innerText || el.getAttribute('aria-label'))));
  }

  async function applyOldestFirstSort() {
    if (selectedLooksOldest()) return {applied: true, method: 'already-selected'};

    const clickable = [...document.querySelectorAll('button, yt-button-shape button, tp-yt-paper-button, [role="button"]')]
      .filter(visible);
    let sortButton = clickable.find(el => {
      const t = clean(`${el.innerText || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('title') || ''}`);
      return /(^|\s)sort(\s|$)|sort playlist/i.test(t);
    });

    if (!sortButton) {
      // Some YouTube layouts expose the current sort value itself as the clickable control.
      sortButton = clickable.find(el => /manual|date added|newest|oldest/i.test(clean(el.innerText)));
    }

    if (!sortButton) return {applied: false, method: 'sort-control-not-found'};
    sortButton.click();
    await sleep(700);

    const menuCandidates = [...document.querySelectorAll('tp-yt-paper-item, ytd-menu-service-item-renderer, [role="menuitem"], [role="option"], yt-list-item-view-model, ytd-menu-navigation-item-renderer')]
      .filter(visible);
    const oldest = menuCandidates.find(el => /date\s+added.*oldest|oldest.*date\s+added/i.test(clean(el.innerText)));
    if (!oldest) {
      document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
      return {applied: false, method: 'oldest-option-not-found'};
    }

    oldest.click();
    await sleep(1800);
    window.scrollTo(0, 0);
    await sleep(500);
    return {applied: true, method: 'clicked-oldest'};
  }

  function extractVisibleRows(accumulator) {
    const rows = [...document.querySelectorAll('ytd-playlist-video-renderer')];
    for (const row of rows) {
      const titleAnchor = row.querySelector('a#video-title, a[href*="watch?v="]');
      if (!titleAnchor) continue;
      const id = videoIdFromHref(titleAnchor.href || titleAnchor.getAttribute('href'));
      if (!id || accumulator.has(id)) continue;

      const title = clean(titleAnchor.getAttribute('title') || titleAnchor.textContent) || `YouTube video ${id}`;
      const channel = clean(row.querySelector('ytd-channel-name a, #channel-name a, a.yt-simple-endpoint.yt-formatted-string')?.textContent);
      const duration = clean(row.querySelector('ytd-thumbnail-overlay-time-status-renderer #text, ytd-thumbnail-overlay-time-status-renderer span, #overlays #text')?.textContent);
      const href = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
      accumulator.set(id, {
        videoId: id,
        url: href,
        title,
        channel,
        duration,
        source: 'watch_later',
        sourceOrder: accumulator.size
      });
    }
  }

  async function scrapeWatchLater() {
    if (!(location.pathname === '/playlist' && new URL(location.href).searchParams.get('list') === 'WL')) {
      throw new Error('This is not the YouTube Watch Later page.');
    }

    // Allow the SPA to render the first batch.
    for (let i = 0; i < 20 && !document.querySelector('ytd-playlist-video-renderer'); i++) await sleep(300);

    const sort = await applyOldestFirstSort();
    const found = new Map();
    window.scrollTo(0, 0);
    await sleep(400);

    let stableRounds = 0;
    let previousCount = -1;
    let rounds = 0;
    const maxRounds = 350;

    while (stableRounds < 6 && rounds < maxRounds) {
      extractVisibleRows(found);
      chrome.runtime.sendMessage({type: 'YT_BRAIN_WATCH_LATER_PROGRESS', count: found.size, round: rounds}).catch(() => {});

      if (found.size === previousCount) stableRounds += 1;
      else stableRounds = 0;
      previousCount = found.size;

      window.scrollTo(0, Math.max(document.documentElement.scrollHeight, document.body.scrollHeight));
      await sleep(850);
      rounds += 1;
    }

    // One final collection after the last lazy-load cycle.
    extractVisibleRows(found);
    const items = [...found.values()].map((item, index) => ({...item, sourceOrder: index}));
    if (!items.length) {
      throw new Error('No Watch Later videos were found. If the playlist is not empty, open Watch Later once in YouTube and try syncing again.');
    }

    return {
      ok: true,
      items,
      sortVerified: sort.applied,
      sortMethod: sort.method,
      complete: rounds < maxRounds,
      rounds
    };
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type !== 'YT_BRAIN_SCRAPE_WATCH_LATER') return;
    scrapeWatchLater()
      .then(sendResponse)
      .catch(error => sendResponse({ok: false, error: error?.message || String(error)}));
    return true;
  });
})();
