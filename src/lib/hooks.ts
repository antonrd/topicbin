import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { setBadgeCount } from './badge';
import { db } from './db';
import { DEFAULT_SETTINGS, getSettings, settingsItem } from './settings';
import { listTagCounts } from './tags';
import type { Settings } from './types';

export function useTopics() {
  return useLiveQuery(() => db.topics.orderBy('order').toArray(), []);
}

/** Tags in use with counts, most used first. */
export function useTagCounts() {
  return useLiveQuery(listTagCounts, []);
}

export function useSettings(): Settings | undefined {
  const [settings, setSettings] = useState<Settings>();
  useEffect(() => {
    void getSettings().then(setSettings);
    return settingsItem.watch((value) => setSettings({ ...DEFAULT_SETTINGS, ...value }));
  }, []);
  return settings;
}

/** Current time, refreshed periodically so ages and staleness stay accurate on long-open pages. */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Keeps the toolbar badge in sync with what the page shows. */
export function useBadgeSync(staleCount: number | undefined) {
  useEffect(() => {
    if (staleCount != null) setBadgeCount(staleCount).catch(() => {});
  }, [staleCount]);
}

/** Current location hash without the leading `#`, e.g. `/triage`. */
export function useHashRoute(fallback: string) {
  const read = () => window.location.hash.replace(/^#/, '') || fallback;
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

/** True when a keyboard event comes from a text field, so global shortcuts should be ignored. */
export function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}
