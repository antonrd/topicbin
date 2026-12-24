import { db } from './db';
import type { Note, Task } from './types';

/**
 * Notes are a journal on a task. Writing one means you're engaging with the task, so adding a
 * note also resets its staleness clock. Editing or deleting an old note does not.
 */
export async function addNote(
  taskId: string,
  text: string,
  now = Date.now(),
): Promise<Note | undefined> {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  const note: Note = { id: crypto.randomUUID(), text: trimmed, createdAt: now };
  await db.tasks
    .where('id')
    .equals(taskId)
    .modify((t: Task) => {
      t.notes = [...t.notes, note];
      t.lastTouchedAt = now;
    });
  return note;
}

export async function updateNote(taskId: string, noteId: string, text: string, now = Date.now()) {
  const trimmed = text.trim();
  if (!trimmed) return deleteNote(taskId, noteId);
  await db.tasks
    .where('id')
    .equals(taskId)
    .modify((t: Task) => {
      t.notes = t.notes.map((n) =>
        n.id === noteId && n.text !== trimmed ? { ...n, text: trimmed, updatedAt: now } : n,
      );
    });
}

export async function deleteNote(taskId: string, noteId: string) {
  await db.tasks
    .where('id')
    .equals(taskId)
    .modify((t: Task) => {
      t.notes = t.notes.filter((n) => n.id !== noteId);
    });
}

/** Puts a deleted note back in its original place (used for undo), leaving other edits intact. */
export async function restoreNote(taskId: string, note: Note) {
  await db.tasks
    .where('id')
    .equals(taskId)
    .modify((t: Task) => {
      if (t.notes.some((n) => n.id === note.id)) return;
      t.notes = [...t.notes, note].sort((a, b) => a.createdAt - b.createdAt);
    });
}
