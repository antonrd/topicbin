import { browser } from 'wxt/browser';
import { db } from './db';
import { getSettings } from './settings';
import { isStale } from './stale';

export async function countStale(now = Date.now()): Promise<number> {
  const { staleAfterDays } = await getSettings();
  const open = await db.tasks.where('status').equals('open').toArray();
  return open.filter((t) => isStale(t, now, staleAfterDays)).length;
}

export async function setBadgeCount(count: number) {
  await browser.action.setBadgeBackgroundColor({ color: '#d97706' });
  await browser.action.setBadgeText({
    text: count === 0 ? '' : count > 99 ? '99+' : String(count),
  });
  await browser.action.setTitle({
    title:
      count === 0
        ? 'Save this tab to TabBucket'
        : `Save this tab to TabBucket (${count} to review)`,
  });
}

export async function refreshBadge() {
  await setBadgeCount(await countStale());
}
