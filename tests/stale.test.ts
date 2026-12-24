import { describe, expect, it } from 'vitest';
import { DAY } from '@/lib/dates';
import { isStale, staleQueue } from '@/lib/stale';
import type { Task } from '@/lib/types';

const NOW = new Date(2026, 9, 12, 12).getTime();

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: crypto.randomUUID(),
    url: 'https://example.com',
    normalizedUrl: 'example.com',
    title: 'Example',
    kind: 'other',
    topicId: 't',
    priority: 2,
    tags: [],
    notes: [],
    status: 'open',
    createdAt: NOW - 30 * DAY,
    lastTouchedAt: NOW,
    ...overrides,
  };
}

describe('isStale', () => {
  it('is false for recently touched tasks', () => {
    expect(isStale(task({ lastTouchedAt: NOW - 5 * DAY }), NOW, 21)).toBe(false);
  });

  it('is true once untouched for longer than the threshold', () => {
    expect(isStale(task({ lastTouchedAt: NOW - 22 * DAY }), NOW, 21)).toBe(true);
  });

  it('is true for overdue tasks even if touched recently', () => {
    expect(isStale(task({ deadline: NOW - 1 }), NOW, 21)).toBe(true);
  });

  it('is false while snoozed, even if old or overdue', () => {
    const snoozed = task({
      lastTouchedAt: NOW - 100 * DAY,
      deadline: NOW - DAY,
      snoozedUntil: NOW + DAY,
    });
    expect(isStale(snoozed, NOW, 21)).toBe(false);
  });

  it('is true once a snooze runs out, even if touched recently', () => {
    expect(isStale(task({ snoozedUntil: NOW - 1 }), NOW, 21)).toBe(true);
  });

  it('is never true for done or discarded tasks', () => {
    expect(isStale(task({ status: 'done', lastTouchedAt: 0 }), NOW, 21)).toBe(false);
    expect(isStale(task({ status: 'discarded', deadline: 0 }), NOW, 21)).toBe(false);
  });

  it('with no threshold (null), age alone never makes a task stale', () => {
    expect(isStale(task({ lastTouchedAt: 0 }), NOW, null)).toBe(false);
  });

  it('with no threshold, deadlines and expired snoozes still do', () => {
    expect(isStale(task({ lastTouchedAt: 0, deadline: NOW - 1 }), NOW, null)).toBe(true);
    expect(isStale(task({ snoozedUntil: NOW - 1 }), NOW, null)).toBe(true);
    expect(isStale(task({ snoozedUntil: NOW + DAY, deadline: NOW - 1 }), NOW, null)).toBe(false);
  });

  it('with a 0-day threshold, everything touched before now is stale', () => {
    expect(isStale(task({ lastTouchedAt: NOW - 1 }), NOW, 0)).toBe(true);
  });
});

describe('staleQueue', () => {
  it('returns stale tasks, least recently touched first', () => {
    const a = task({ id: 'a', lastTouchedAt: NOW - 30 * DAY });
    const b = task({ id: 'b', lastTouchedAt: NOW - 60 * DAY });
    const fresh = task({ id: 'fresh' });
    expect(staleQueue([a, fresh, b], NOW, 21).map((t) => t.id)).toEqual(['b', 'a']);
  });
});
