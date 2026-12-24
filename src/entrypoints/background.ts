import { browser, type Browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { refreshBadge } from '@/lib/badge';
import { captureFavicon } from '@/lib/favicon';
import { getSettings } from '@/lib/settings';
import { findTaskByUrl, resolveDefaultTopic, saveTask } from '@/lib/tasks';
import { closeTabs, openDashboard } from '@/lib/tabs';
import { isSaveableUrl } from '@/lib/url';

const BADGE_ALARM = 'refresh-badge';

async function flashBadge(text: string, color: string) {
  await browser.action.setBadgeBackgroundColor({ color });
  await browser.action.setBadgeText({ text });
  setTimeout(() => void refreshBadge(), 1500);
}

/**
 * Shows the entry for a page that is already saved (open or archived) instead of saving it again.
 * The menu text can't change per page without the `tabs` permission, so the action adapts instead.
 * Returns true if the page was already saved.
 */
async function showIfSaved(url: string): Promise<boolean> {
  const existing = await findTaskByUrl(url);
  if (!existing) return false;
  await openDashboard(`#/task/${existing.id}`);
  await flashBadge('✓', '#2563eb');
  return true;
}

/**
 * Saves a tab with the default topic & priority, then closes it if the setting says so.
 * An already-saved page is left open and its entry is shown instead.
 */
async function quickSave(tab: Browser.tabs.Tab | undefined) {
  if (!tab || !isSaveableUrl(tab.url)) {
    await flashBadge('✗', '#dc2626');
    return;
  }
  if (await showIfSaved(tab.url)) return;
  const settings = await getSettings();
  const topic = await resolveDefaultTopic(settings.defaultTopicId);
  if (!topic) return;
  await saveTask({
    url: tab.url,
    title: tab.title ?? tab.url,
    favIconUrl: await captureFavicon(tab.favIconUrl, tab.url),
    topicId: topic.id,
    priority: settings.defaultPriority,
  });
  if (settings.closeTabAfterSave) await closeTabs([tab]);
  await flashBadge('✓', '#16a34a');
}

async function saveLink(url: string, title: string) {
  if (await showIfSaved(url)) return;
  const settings = await getSettings();
  const topic = await resolveDefaultTopic(settings.defaultTopicId);
  if (!topic) return;
  await saveTask({ url, title, topicId: topic.id, priority: settings.defaultPriority });
  await flashBadge('✓', '#16a34a');
}

export default defineBackground(() => {
  // Browser tests can't press shortcuts or use context menus, so their build exposes the handlers.
  if (__TABBUCKET_E2E__) Object.assign(globalThis, { __tabbucket: { quickSave, saveLink } });

  browser.runtime.onInstalled.addListener(async () => {
    await browser.contextMenus.removeAll();
    browser.contextMenus.create({
      id: 'save-tab',
      title: 'Save tab to TabBucket (or open it if already saved)',
      contexts: ['page'],
    });
    browser.contextMenus.create({
      id: 'save-link',
      title: 'Save link to TabBucket (or open it if already saved)',
      contexts: ['link'],
    });
    browser.contextMenus.create({
      id: 'open-dashboard',
      title: 'Open TabBucket dashboard',
      contexts: ['action'],
    });
    await browser.alarms.create(BADGE_ALARM, { periodInMinutes: 60 });
    await refreshBadge();
  });

  browser.runtime.onStartup.addListener(() => void refreshBadge());

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === BADGE_ALARM) void refreshBadge();
  });

  browser.commands.onCommand.addListener(async (command, tab) => {
    if (command === 'quick-save') {
      const [active] =
        tab?.id != null ? [tab] : await browser.tabs.query({ active: true, currentWindow: true });
      await quickSave(active);
    } else if (command === 'open-dashboard') {
      await openDashboard();
    }
  });

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId === 'save-tab') {
      await quickSave(tab);
    } else if (info.menuItemId === 'save-link' && isSaveableUrl(info.linkUrl)) {
      await saveLink(info.linkUrl, info.selectionText?.trim() || info.linkUrl);
    } else if (info.menuItemId === 'open-dashboard') {
      await openDashboard();
    }
  });
});
