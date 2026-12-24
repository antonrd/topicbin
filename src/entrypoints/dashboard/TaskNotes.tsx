import { useEffect, useRef, useState } from 'react';
import { formatDateTime } from '@/lib/dates';
import { addNote, deleteNote, restoreNote, updateNote } from '@/lib/notes';
import { updateTasks } from '@/lib/tasks';
import type { Note, Task } from '@/lib/types';
import { useToast } from './toast';

const isMod = (e: React.KeyboardEvent) => e.metaKey || e.ctrlKey;
const MOD_KEY_LABEL = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl';

/** Unsent note text per task, so closing the drawer or leaving the page doesn't lose it. */
const drafts = new Map<string, string>();

/** "Why I saved this" plus the notes journal. Used by the notes drawer and the entry page. */
export function TaskNotes({ task, autoFocus = false }: { task: Task; autoFocus?: boolean }) {
  const toast = useToast();
  const [draft, setDraftState] = useState(() => drafts.get(task.id) ?? '');
  const setDraft = (text: string) => {
    setDraftState(text);
    if (text) drafts.set(task.id, text);
    else drafts.delete(task.id);
  };

  async function add() {
    if (!draft.trim()) return;
    await addNote(task.id, draft);
    setDraft('');
  }

  async function remove(note: Note) {
    await deleteNote(task.id, note.id);
    toast('Note deleted', () => restoreNote(task.id, note));
  }

  const notes = [...task.notes].reverse(); // newest first

  return (
    <>
      <section className="border-b border-zinc-200 p-5 dark:border-zinc-800">
        <h3 className="label mb-1.5">Why I saved this</h3>
        <IntentionField key={task.id} task={task} />
      </section>

      <section className="flex-1 p-5">
        <h3 className="label mb-1.5">
          Notes & learnings{' '}
          {task.notes.length > 0 && <span className="normal-case">({task.notes.length})</span>}
        </h3>
        <textarea
          autoFocus={autoFocus}
          className="input w-full"
          rows={3}
          placeholder="A thought, a takeaway, what to do next…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && isMod(e)) {
              e.preventDefault();
              void add();
            }
          }}
          aria-label="New note"
        />
        <div className="mt-2 flex items-center justify-end gap-3">
          <span className="text-xs text-zinc-400">
            <span className="kbd">{MOD_KEY_LABEL}</span> <span className="kbd">↵</span>
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!draft.trim()}
            onClick={() => void add()}
          >
            Add note
          </button>
        </div>

        {notes.length === 0 ? (
          <p className="mt-6 text-center text-sm text-zinc-500">
            No notes yet. Jot down what you think or learn as you go through it.
          </p>
        ) : (
          <ol className="mt-5 space-y-3">
            {notes.map((note) => (
              <NoteItem
                key={note.id}
                taskId={task.id}
                note={note}
                onDelete={() => void remove(note)}
              />
            ))}
          </ol>
        )}
      </section>
    </>
  );
}

function IntentionField({ task }: { task: Task }) {
  const [value, setValue] = useState(task.intention ?? '');
  const latest = useRef({ value, task });
  latest.current = { value, task };

  const save = () => {
    const { value, task } = latest.current;
    const next = value.trim() || undefined;
    if (next !== task.intention) void updateTasks([task.id], { intention: next });
  };
  // Also save on unmount: closing the drawer with Escape doesn't blur the field first.
  useEffect(() => save, []);

  return (
    <textarea
      className="input w-full"
      rows={2}
      placeholder="What did you want to get out of this?"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      aria-label="Why I saved this"
    />
  );
}

function NoteItem({
  taskId,
  note,
  onDelete,
}: {
  taskId: string;
  note: Note;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note.text);

  async function save() {
    await updateNote(taskId, note.id, text);
    setEditing(false);
  }

  return (
    <li className="group rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
      {editing ? (
        <>
          <textarea
            autoFocus
            className="input w-full"
            rows={Math.min(10, Math.max(3, text.split('\n').length))}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && isMod(e)) {
                e.preventDefault();
                void save();
              } else if (e.key === 'Escape') {
                e.stopPropagation(); // cancel the edit, don't close the drawer
                e.nativeEvent.stopImmediatePropagation();
                setText(note.text);
                setEditing(false);
              }
            }}
            aria-label="Edit note"
          />
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void save()}>
              Save
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setText(note.text);
                setEditing(false);
              }}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm break-words whitespace-pre-wrap">
            <Linkified text={note.text} />
          </p>
          <div className="mt-2 flex items-center gap-3 text-xs text-zinc-500">
            <span title={note.updatedAt ? `Edited ${formatDateTime(note.updatedAt)}` : undefined}>
              {formatDateTime(note.createdAt)}
              {note.updatedAt && ' · edited'}
            </span>
            <span className="ml-auto flex gap-2 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
              <button
                type="button"
                className="hover:text-zinc-900 hover:underline dark:hover:text-zinc-100"
                onClick={() => setEditing(true)}
              >
                Edit
              </button>
              <button
                type="button"
                className="text-red-600 hover:underline dark:text-red-400"
                onClick={onDelete}
              >
                Delete
              </button>
            </span>
          </div>
        </>
      )}
    </li>
  );
}

/** Renders URLs in plain text as links that open in a new tab. */
function Linkified({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/g);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noreferrer"
            className="text-indigo-600 underline break-all dark:text-indigo-400"
          >
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </>
  );
}
