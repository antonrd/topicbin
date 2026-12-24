import { storage } from 'wxt/utils/storage';
import type { Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  // Off by default: TabBucket works as a plain organiser; age-based review is opt-in.
  staleAfterDays: null,
  defaultPriority: 2,
  closeTabAfterSave: true,
};

export const settingsItem = storage.defineItem<Partial<Settings>>('local:settings', {
  fallback: {},
});

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await settingsItem.getValue()) };
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch };
  await settingsItem.setValue(next);
  return next;
}
