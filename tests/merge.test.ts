import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { db, TabBucketDB } from '@/lib/db';
import { exportData, importData, parseImport } from '@/lib/exportImport';
import { duplicateGroups, mergeTasks, pickPrimary } from '@/lib/merge';
import { addNote } from '@/lib/notes';
import { findTaskByUrl, listTopics, saveTask, setStatus } from '@/lib/tasks';
import type { Task } from '@/lib/types';

function task(overrides: Partial<Task>): Task {
  return {
    id: crypto.randomUUID(),
    url: 'https://a.com/x',
    normalizedUrl: 'a.com/x',
    title: 'X',
    kind: 'article',
    topicId: 't',
    priority: 2,
    tags: [],
    notes: [],
    status: 'open',
    createdAt: 100,
    lastTouchedAt: 100,
    ...overrides,
  };
}

describe('merge helpers', () => {
  it('prefers open, then done, then discarded, then most recently touched', () => {
    const discarded = task({ status: 'discarded', lastTouchedAt: 900 });
    const doneOld = task({ status: 'done', lastTouchedAt: 100 });
    const doneNew = task({ status: 'done', lastTouchedAt: 500 });
    const open = task({ status: 'open', lastTouchedAt: 1 });
    expect(pickPrimary([discarded, doneOld, doneNew]).id).toBe(doneNew.id);
    expect(pickPrimary([discarded, doneNew, open]).id).toBe(open.id);
  });

  it('keeps the primary fields and combines notes, tags, intentions and dates', () => {
    const primary = task({
      priority: 1,
      topicId: 'p',
      tags: ['a'],
      intention: 'Learn X',
      notes: [{ id: 'n2', text: 'later', createdAt: 20 }],
      createdAt: 500,
      lastTouchedAt: 900,
    });
    const other = task({
      priority: 3,
      topicId: 'o',
      tags: ['a', 'b'],
      intention: 'For the team',
      deadline: 42,
      notes: [{ id: 'n1', text: 'earlier', createdAt: 10 }],
      createdAt: 100,
      lastTouchedAt: 300,
    });
    expect(mergeTasks(primary, [other])).toMatchObject({
      id: primary.id,
      priority: 1,
      topicId: 'p',
      tags: ['a', 'b'],
      intention: 'Learn X\n\nFor the team',
      deadline: 42,
      notes: [
        { id: 'n1', text: 'earlier', createdAt: 10 },
        { id: 'n2', text: 'later', createdAt: 20 },
      ],
      createdAt: 100,
      lastTouchedAt: 900,
    });
  });

  it('does not repeat identical intentions', () => {
    expect(mergeTasks(task({ intention: 'Same' }), [task({ intention: ' Same ' })]).intention).toBe(
      'Same',
    );
  });

  it('groups only real duplicates', () => {
    const a1 = task({ normalizedUrl: 'a' });
    const a2 = task({ normalizedUrl: 'a' });
    const b = task({ normalizedUrl: 'b' });
    expect(duplicateGroups([a1, b, a2])).toEqual([[a1, a2]]);
  });
});

describe('one task per page', () => {
  async function saveA(priority: 1 | 2 | 3 = 2) {
    const topicId = (await listTopics())[0]!.id;
    return saveTask({ url: 'https://example.com/a', title: 'A', topicId, priority });
  }

  it('re-saving an archived page brings back its notes', async () => {
    const { task } = await saveA();
    await addNote(task.id, 'what I learned');
    await setStatus([task.id], 'done');
    const again = await saveA();
    expect(again.task.notes.map((n) => n.text)).toEqual(['what I learned']);
    expect((await findTaskByUrl('https://example.com/a'))?.status).toBe('open');
  });

  it('restoring an archived copy merges it into the open one', async () => {
    // Recreate the pre-fix situation directly: an archived and an open copy of the same page.
    const archived = task({
      id: 'archived',
      normalizedUrl: 'example.com/a',
      status: 'done',
      closedAt: 50,
      tags: ['old'],
      notes: [{ id: 'n', text: 'from before', createdAt: 10 }],
    });
    const open = task({ id: 'open', normalizedUrl: 'example.com/a', priority: 1, tags: ['new'] });
    await db.tasks.bulkAdd([archived, open]);

    expect(await setStatus(['archived'], 'open')).toEqual({ merged: 1 });
    expect(await db.tasks.count()).toBe(1);
    expect(await db.tasks.get('open')).toMatchObject({
      status: 'open',
      priority: 1,
      tags: ['new', 'old'],
      notes: [{ id: 'n', text: 'from before', createdAt: 10 }],
    });
  });

  it('restoring without an open twin just reopens it', async () => {
    const { task } = await saveA();
    await setStatus([task.id], 'discarded');
    expect(await setStatus([task.id], 'open')).toEqual({ merged: 0 });
    expect((await db.tasks.get(task.id))?.status).toBe('open');
  });

  it('import merges a second copy of a page that already exists', async () => {
    await saveA();
    const file = await exportData();
    file.tasks = file.tasks.map((t) => ({ ...t, id: 'imported-copy', priority: 3 }));
    const result = await importData(parseImport(JSON.stringify(file)), 'merge');
    expect(result.merged).toBe(1);
    expect(await db.tasks.count()).toBe(1);
  });
});

describe('v4 upgrade', () => {
  it('merges duplicates left by earlier versions', async () => {
    const name = 'tabbucket-dedupe-migration-test';
    const v3 = new Dexie(name);
    v3.version(1).stores({ tasks: 'id', topics: 'id, order' });
    v3.version(2).stores({
      tasks:
        'id, status, topicId, priority, deadline, lastTouchedAt, normalizedUrl, createdAt, *tags',
    });
    v3.version(3).stores({});
    await v3
      .table('tasks')
      .bulkAdd([
        task({ id: 'old', status: 'done', notes: [{ id: 'n', text: 'kept', createdAt: 1 }] }),
        task({ id: 'new', status: 'open', lastTouchedAt: 999 }),
        task({ id: 'other', normalizedUrl: 'b.com' }),
      ]);
    v3.close();

    const v4 = new TabBucketDB(name);
    const all = await v4.tasks.toArray();
    expect(all.map((t) => t.id).sort()).toEqual(['new', 'other']);
    expect(all.find((t) => t.id === 'new')?.notes.map((n) => n.text)).toEqual(['kept']);
    await v4.delete();
  });
});
