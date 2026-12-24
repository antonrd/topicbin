import { db } from './db';
import type { Task } from './types';

export const MAX_TAG_LENGTH = 40;

/** Lowercase, trimmed, single-spaced, without a leading `#` or commas. Empty string if nothing is left. */
export function normalizeTag(raw: string): string {
  return raw
    .replace(/,/g, ' ')
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .slice(0, MAX_TAG_LENGTH);
}

/** Normalises, drops empties and duplicates, keeps first-seen order. */
export function normalizeTags(raw: string[]): string[] {
  return [...new Set(raw.map(normalizeTag).filter(Boolean))];
}

export function mergeTags(a: string[], b: string[]): string[] {
  return normalizeTags([...a, ...b]);
}

export interface TagCount {
  tag: string;
  open: number;
  total: number;
}

/** All tags in use with how many open/total tasks carry them, most used (open) first. */
export async function listTagCounts(): Promise<TagCount[]> {
  const counts = new Map<string, TagCount>();
  await db.tasks.each((t) => {
    for (const tag of t.tags ?? []) {
      const c = counts.get(tag) ?? { tag, open: 0, total: 0 };
      c.total++;
      if (t.status === 'open') c.open++;
      counts.set(tag, c);
    }
  });
  return [...counts.values()].sort(
    (a, b) => b.open - a.open || b.total - a.total || a.tag.localeCompare(b.tag),
  );
}

/** Tags are a label, not a touch: these bulk helpers leave `lastTouchedAt` alone. */
export async function addTags(ids: string[], tags: string[]) {
  const add = normalizeTags(tags);
  if (add.length === 0) return;
  await db.transaction('rw', db.tasks, async () => {
    const tasks = (await db.tasks.bulkGet(ids)).filter((t): t is Task => !!t);
    await db.tasks.bulkPut(tasks.map((t) => ({ ...t, tags: mergeTags(t.tags, add) })));
  });
}

export async function removeTag(ids: string[], tag: string) {
  await db.transaction('rw', db.tasks, async () => {
    const tasks = (await db.tasks.bulkGet(ids)).filter((t): t is Task => !!t);
    await db.tasks.bulkPut(tasks.map((t) => ({ ...t, tags: t.tags.filter((x) => x !== tag) })));
  });
}

export async function setTags(id: string, tags: string[]) {
  await db.tasks.update(id, { tags: normalizeTags(tags) });
}

/** Renames a tag on every task. Renaming onto an existing tag merges the two. */
export async function renameTag(from: string, to: string) {
  const target = normalizeTag(to);
  if (!target || target === from) return;
  await db.tasks
    .where('tags')
    .equals(from)
    .modify((t) => {
      t.tags = normalizeTags(t.tags.map((x) => (x === from ? target : x)));
    });
}

export async function deleteTag(tag: string) {
  await db.tasks
    .where('tags')
    .equals(tag)
    .modify((t) => {
      t.tags = t.tags.filter((x) => x !== tag);
    });
}
