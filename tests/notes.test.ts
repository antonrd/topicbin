import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { db, TabBucketDB } from '@/lib/db';
import { exportData, parseImport } from '@/lib/exportImport';
import { addNote, deleteNote, restoreNote, updateNote } from '@/lib/notes';
import { listTopics, saveTask, taskSearchText } from '@/lib/tasks';

async function newTask() {
  const topicId = (await listTopics())[0]!.id;
  return (await saveTask({ url: 'https://a.com/x', title: 'X', topicId, priority: 2 }, 0)).task;
}

describe('notes journal', () => {
  it('adds trimmed notes in order and touches the task', async () => {
    const t = await newTask();
    await addNote(t.id, '  first thought ', 100);
    await addNote(t.id, 'second', 200);
    const saved = await db.tasks.get(t.id);
    expect(saved?.notes.map((n) => [n.text, n.createdAt])).toEqual([
      ['first thought', 100],
      ['second', 200],
    ]);
    expect(saved?.lastTouchedAt).toBe(200);
  });

  it('ignores empty notes', async () => {
    const t = await newTask();
    expect(await addNote(t.id, '   ')).toBeUndefined();
    expect((await db.tasks.get(t.id))?.notes).toEqual([]);
  });

  it('edits set updatedAt without touching the task; empty edit deletes', async () => {
    const t = await newTask();
    const a = (await addNote(t.id, 'draft', 100))!;
    const b = (await addNote(t.id, 'other', 100))!;
    await updateNote(t.id, a.id, 'final', 500);
    let saved = await db.tasks.get(t.id);
    expect(saved?.notes[0]).toMatchObject({ text: 'final', createdAt: 100, updatedAt: 500 });
    expect(saved?.lastTouchedAt).toBe(100);

    await updateNote(t.id, a.id, 'final', 900); // unchanged text keeps updatedAt
    expect((await db.tasks.get(t.id))?.notes[0]?.updatedAt).toBe(500);

    await updateNote(t.id, b.id, '  ');
    saved = await db.tasks.get(t.id);
    expect(saved?.notes.map((n) => n.id)).toEqual([a.id]);
  });

  it('deletes a note', async () => {
    const t = await newTask();
    const a = (await addNote(t.id, 'gone'))!;
    await deleteNote(t.id, a.id);
    expect((await db.tasks.get(t.id))?.notes).toEqual([]);
  });

  it('re-saving a page keeps its notes', async () => {
    const t = await newTask();
    await addNote(t.id, 'learned something');
    const topicId = (await listTopics())[1]!.id;
    const again = await saveTask({ url: 'https://a.com/x', title: 'X', topicId, priority: 1 });
    expect(again.task.notes.map((n) => n.text)).toEqual(['learned something']);
  });

  it('search covers intention and notes', async () => {
    const t = await newTask();
    await addNote(t.id, 'Borrow checker finally clicked');
    const saved = (await db.tasks.get(t.id))!;
    expect(taskSearchText({ ...saved, intention: 'Prep for interview' })).toContain(
      'borrow checker',
    );
    expect(taskSearchText({ ...saved, intention: 'Prep for interview' })).toContain(
      'prep for interview',
    );
  });
});

describe('migrating the old single note', () => {
  it('moves v2 `note` to `intention` and adds an empty journal', async () => {
    const name = 'tabbucket-notes-migration-test';
    const v2 = new Dexie(name);
    v2.version(1).stores({ tasks: 'id', topics: 'id, order' });
    v2.version(2).stores({
      tasks:
        'id, status, topicId, priority, deadline, lastTouchedAt, normalizedUrl, createdAt, *tags',
    });
    await v2.table('tasks').bulkAdd([
      { id: 'with', url: 'https://a.com', status: 'open', tags: [], note: 'watch with team' },
      { id: 'without', url: 'https://b.com', status: 'open', tags: [] },
    ]);
    v2.close();

    const v3 = new TabBucketDB(name);
    const withNote = await v3.tasks.get('with');
    expect(withNote).toMatchObject({ intention: 'watch with team', notes: [] });
    expect(withNote).not.toHaveProperty('note');
    expect(await v3.tasks.get('without')).toMatchObject({ notes: [] });
    await v3.delete();
  });

  it('imports older export files: `note` becomes `intention`, bad notes are dropped', async () => {
    const file = {
      app: 'tabbucket',
      schemaVersion: 2,
      exportedAt: '',
      topics: [{ id: 't1', name: 'One', color: '#000', order: 0 }],
      tasks: [
        { id: 'a', url: 'https://a.com', status: 'open', topicId: 't1', note: 'old note' },
        {
          id: 'b',
          url: 'https://b.com',
          status: 'open',
          topicId: 't1',
          notes: [{ id: 'n', text: 'ok', createdAt: 1 }, { text: 'broken' }],
        },
      ],
    };
    const [a, b] = parseImport(JSON.stringify(file)).tasks;
    expect(a).toMatchObject({ intention: 'old note', notes: [] });
    expect(a).not.toHaveProperty('note');
    expect(b?.notes).toEqual([{ id: 'n', text: 'ok', createdAt: 1 }]);
    expect((await exportData()).schemaVersion).toBe(3);
  });
});

describe('restoreNote', () => {
  it('puts a deleted note back in order without reverting other changes', async () => {
    const t = await newTask();
    const a = (await addNote(t.id, 'a', 100))!;
    await addNote(t.id, 'b', 200);
    await deleteNote(t.id, a.id);
    await db.tasks.update(t.id, { intention: 'changed meanwhile' });
    await restoreNote(t.id, a);
    await restoreNote(t.id, a); // idempotent
    const saved = await db.tasks.get(t.id);
    expect(saved?.notes.map((n) => n.text)).toEqual(['a', 'b']);
    expect(saved?.intention).toBe('changed meanwhile');
  });
});
