import { browser, type Browser } from 'wxt/browser';

const DASHBOARD_PATH = '/dashboard.html';

/** Focuses an existing dashboard tab or opens a new one. `hash` selects the view, e.g. `#/triage`. */
export async function openDashboard(hash = '') {
  const base = browser.runtime.getURL(DASHBOARD_PATH);
  // runtime.getContexts lists this extension's own pages, so no `tabs` permission is needed.
  const contexts = await browser.runtime.getContexts({
    contextTypes: ['TAB' as Browser.runtime.ContextType],
  });
  const existing = contexts.find((c) => c.documentUrl?.startsWith(base) && c.tabId >= 0);
  if (existing) {
    await browser.tabs.update(existing.tabId, {
      active: true,
      ...(hash ? { url: base + hash } : {}),
    });
    if (existing.windowId >= 0) await browser.windows.update(existing.windowId, { focused: true });
  } else {
    await browser.tabs.create({ url: base + hash });
  }
}

/** Opens a dashboard view in a new tab, leaving any open dashboard (e.g. a review) as it is. */
export async function openDashboardInNewTab(hash: string) {
  await browser.tabs.create({ url: browser.runtime.getURL(DASHBOARD_PATH) + hash });
}

/** Closes tabs, opening a new tab first if that would otherwise close the whole window. */
export async function closeTabs(tabs: Browser.tabs.Tab[]) {
  const ids = tabs.map((t) => t.id).filter((id): id is number => id != null);
  if (ids.length === 0) return;
  const windowId = tabs[0]!.windowId;
  const all = await browser.tabs.query({ windowId });
  if (all.every((t) => t.id != null && ids.includes(t.id))) {
    await browser.tabs.create({ windowId, active: true });
  }
  await browser.tabs.remove(ids);
}

export async function openUrl(url: string, active = true) {
  await browser.tabs.create({ url, active });
}
