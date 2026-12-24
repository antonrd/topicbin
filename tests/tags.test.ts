import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { applyFilters, EMPTY_FILTERS } from '@/entrypoints/dashboard/filters';
import { db, TabBucketDB } from '@/lib/db';
import { exportData, parseImport } from '@/lib/exportImport';
import {
  addTags,
  deleteTag,
  listTagCounts,
  normalizeTag,
  normalizeTags,
  removeTag,
  renameTag,
  setTags,
} from '@/lib/tags';
import { listTopics, saveTask, setStatus, updateTasks } from '@/lib/tasks';
import type { Task } from '@/lib/types';

async function save(url: string, tags?: string[], tagMode?: 'replace' | 'merge') {
  const topicId = (await listTopics())[0]!.id;
  return (await saveTask({ url, title: url, topicId, priority: 2, tags, tagMode })).task;
}

describe('normalizeTag(s)', () => {
  it('lowercases, trims, collapses spaces and strips # and commas', () => {
    expect(normalizeTag('  #Machine   Learning ')).toBe('machine learning');
    expect(normalizeTag('a,b')).toBe('a b');
    expect(normalizeTag('   ')).toBe('');
    expect(normalizeTag('x'.repeat(60))).toHaveLength(40);
  });

  it('dedupes after normalising and keeps order', () => {
    expect(normalizeTags(['Rust', 'rust', ' #RUST', '', 'work'])).toEqual(['rust', 'work']);
  });
});

describe('saving with tags', () => {
  it('stores normalised tags and defaults to none', async () => {
    expect((await save('https://a.com/1', ['Rust', 'rust', 'Work'])).tags).toEqual([
      'rust',
      'work',
    ]);
    expect((await save('https://a.com/2')).tags).toEqual([]);
  });

  it('re-saving without tags keeps them, with tags replaces them, with merge adds', async () => {
    await save('https://a.com/x', ['one', 'two']);
    expect((await save('https://a.com/x')).tags).toEqual(['one', 'two']);
    expect((await save('https://a.com/x', ['three'])).tags).toEqual(['three']);
    expect((await save('https://a.com/x', ['four', 'three'], 'merge')).tags).toEqual([
      'three',
      'four',
    ]);
  });

  it('updateTasks normalises tags', async () => {
    const t = await save('https://a.com/1');
    await updateTasks([t.id], { tags: ['A', 'a', 'B'] });
    expect((await db.tasks.get(t.id))?.tags).toEqual(['a', 'b']);
  });
});

describe('tag operations', () => {
  it('bulk add and remove do not touch the task', async () => {
    const a = await save('https://a.com/1', ['x']);
    const b = await save('https://a.com/2');
    await addTags([a.id, b.id], ['Y', 'x']);
    expect((await db.tasks.get(a.id))?.tags).toEqual(['x', 'y']);
    expect((await db.tasks.get(b.id))?.tags).toEqual(['y', 'x']);
    await removeTag([a.id, b.id], 'x');
    expect((await db.tasks.get(a.id))?.tags).toEqual(['y']);
    expect((await db.tasks.get(a.id))?.lastTouchedAt).toBe(a.lastTouchedAt);
    await setTags(b.id, ['Z']);
    expect((await db.tasks.get(b.id))?.tags).toEqual(['z']);
  });

  it('rename merges into an existing tag without duplicates', async () => {
    const a = await save('https://a.com/1', ['js', 'javascript']);
    const b = await save('https://a.com/2', ['js']);
    await renameTag('js', 'JavaScript');
    expect((await db.tasks.get(a.id))?.tags).toEqual(['javascript']);
    expect((await db.tasks.get(b.id))?.tags).toEqual(['javascript']);
  });

  it('delete removes a tag everywhere', async () => {
    const a = await save('https://a.com/1', ['old', 'keep']);
    await deleteTag('old');
    expect((await db.tasks.get(a.id))?.tags).toEqual(['keep']);
  });

  it('counts open and total usage, most used first', async () => {
    await save('https://a.com/1', ['b', 'a']);
    await save('https://a.com/2', ['a']);
    const closed = await save('https://a.com/3', ['b', 'c']);
    await setStatus([closed.id], 'done');
    expect(await listTagCounts()).toEqual([
      { tag: 'a', open: 2, total: 2 },
      { tag: 'b', open: 1, total: 2 },
      { tag: 'c', open: 0, total: 1 },
    ]);
  });
});

describe('filtering by tags', () => {
  const task = (id: string, tags: string[]) =>
    ({ id, tags, notes: [], title: id, url: '', topicId: 't' }) as unknown as Task;
  const tasks = [task('both', ['rust', 'video']), task('rust', ['rust']), task('none', [])];
  const run = (tags: string[], tagMode: 'all' | 'any', search = '') =>
    applyFilters(tasks, { ...EMPTY_FILTERS, tags, tagMode, search }, [], 0, 21).map((t) => t.id);

  it('match all requires every tag', () => {
    expect(run(['rust', 'video'], 'all')).toEqual(['both']);
  });

  it('match any requires at least one', () => {
    expect(run(['rust', 'video'], 'any')).toEqual(['both', 'rust']);
  });

  it('search matches #tags', () => {
    expect(run([], 'all', '#video')).toEqual(['both']);
  });
});

describe('schema migration and old exports', () => {
  it('backfills tags when upgrading a v1 database', async () => {
    const name = 'tabbucket-migration-test';
    const v1 = new Dexie(name);
    v1.version(1).stores({
      tasks: 'id, status, topicId, priority, deadline, lastTouchedAt, normalizedUrl, createdAt',
      topics: 'id, order',
    });
    await v1.table('tasks').add({ id: 'old', url: 'https://a.com', status: 'open' });
    v1.close();

    const v2 = new TabBucketDB(name);
    expect((await v2.tasks.get('old'))?.tags).toEqual([]);
    expect(await v2.tasks.where('tags').equals('x').count()).toBe(0);
    await v2.delete();
  });

  it('accepts v1 export files without tags and exports v2', async () => {
    const file = {
      app: 'tabbucket',
      schemaVersion: 1,
      exportedAt: '',
      topics: [{ id: 't1', name: 'One', color: '#000', order: 0 }],
      tasks: [{ id: 'x', url: 'https://a.com', status: 'open', topicId: 't1' }],
    };
    expect(parseImport(JSON.stringify(file)).tasks[0]?.tags).toEqual([]);
    expect((await exportData()).schemaVersion).toBeGreaterThanOrEqual(2);
  });
});

describe('sorting by last touched', () => {
  it('orders most and least recently touched', async () => {
    const { sortTasks } = await import('@/entrypoints/dashboard/filters');
    const t = (id: string, lastTouchedAt: number) => ({ id, lastTouchedAt }) as unknown as Task;
    const tasks = [t('mid', 2), t('new', 3), t('old', 1)];
    expect(sortTasks(tasks, 'recent').map((x) => x.id)).toEqual(['new', 'mid', 'old']);
    expect(sortTasks(tasks, 'touched').map((x) => x.id)).toEqual(['old', 'mid', 'new']);
  });
});
