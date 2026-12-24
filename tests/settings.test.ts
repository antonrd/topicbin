import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, getSettings, updateSettings } from '@/lib/settings';

describe('settings', () => {
  it('returns defaults when nothing is stored', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('merges updates over defaults', async () => {
    await updateSettings({ staleAfterDays: 3 });
    expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, staleAfterDays: 3 });
  });

  it('keeps "never" (null) instead of falling back to the default', async () => {
    await updateSettings({ staleAfterDays: null });
    expect((await getSettings()).staleAfterDays).toBeNull();
  });
});
