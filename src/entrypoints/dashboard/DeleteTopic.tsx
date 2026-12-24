import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { db } from '@/lib/db';
import { deleteTopic, restoreTopic } from '@/lib/tasks';
import type { Topic } from '@/lib/types';
import { DANGER_BUTTON, DialogShell } from './confirm';
import { useToast } from './toast';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * A "Delete" button for a topic that asks what to do with the topic's pages first: move them to
 * another topic, or delete them as well. Undo is offered afterwards.
 */
export function DeleteTopicButton({
  topic,
  topics,
  className = 'btn btn-sm btn-ghost text-red-600 dark:text-red-400',
  label = 'Delete',
  onDeleted,
}: {
  topic: Topic;
  topics: Topic[];
  className?: string;
  label?: React.ReactNode;
  /** Called after the topic is gone, e.g. to leave its page. */
  onDeleted?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const last = topics.length <= 1;

  return (
    <>
      <button
        type="button"
        className={className}
        disabled={last}
        title={last ? 'You need at least one topic' : `Delete the topic “${topic.name}”`}
        aria-label={`Delete topic ${topic.name}`}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
      {open &&
        createPortal(
          <DeleteTopicDialog
            topic={topic}
            topics={topics}
            onClose={() => setOpen(false)}
            onDeleted={onDeleted}
          />,
          document.body,
        )}
    </>
  );
}

function DeleteTopicDialog({
  topic,
  topics,
  onClose,
  onDeleted,
}: {
  topic: Topic;
  topics: Topic[];
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const toast = useToast();
  const others = topics.filter((t) => t.id !== topic.id);
  const counts = useLiveQuery(async () => {
    const tasks = await db.tasks.where('topicId').equals(topic.id).toArray();
    const open = tasks.filter((t) => t.status === 'open').length;
    return { total: tasks.length, open, closed: tasks.length - open };
  }, [topic.id]);
  const [mode, setMode] = useState<'move' | 'delete'>('move');
  const [target, setTarget] = useState(others[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const confirmButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (counts?.total === 0) confirmButton.current?.focus();
  }, [counts?.total]);

  if (!counts) return null;
  const empty = counts.total === 0;
  const targetName = others.find((t) => t.id === target)?.name ?? '';

  async function submit() {
    if (busy || (!empty && mode === 'move' && !target)) return;
    setBusy(true);
    try {
      const deleted = await deleteTopic(topic.id, empty || mode === 'delete' ? null : target);
      const n = deleted.tasks.length;
      toast(
        n === 0
          ? `Deleted topic “${topic.name}”`
          : mode === 'delete'
            ? `Deleted topic “${topic.name}” and ${plural(n, 'page')}`
            : `Deleted topic “${topic.name}”, moved ${plural(n, 'page')} to ${targetName}`,
        () => restoreTopic(deleted),
      );
      onClose();
      onDeleted?.();
    } catch {
      toast('Could not delete the topic');
      setBusy(false);
    }
  }

  const breakdown =
    counts.closed > 0 ? ` (${counts.open} open, ${counts.closed} done or discarded)` : '';

  return (
    <DialogShell
      title={`Delete “${topic.name}”?`}
      onCancel={onClose}
      onSubmit={() => void submit()}
    >
      <div className="mt-1.5 space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
        {empty ? (
          <p>This topic has no pages. Its name, colour and goal will be removed.</p>
        ) : (
          <>
            <p>
              It has {plural(counts.total, 'page')}
              {breakdown}. What should happen to {counts.total === 1 ? 'it' : 'them'}?
            </p>
            <fieldset className="space-y-2">
              <legend className="sr-only">What to do with the pages</legend>
              <label className="flex items-start gap-2 rounded-lg border border-zinc-200 p-2.5 has-checked:border-indigo-400 has-checked:bg-indigo-50/60 dark:border-zinc-700 dark:has-checked:border-indigo-500 dark:has-checked:bg-indigo-950/40">
                <input
                  type="radio"
                  name="delete-topic-mode"
                  className="mt-1"
                  checked={mode === 'move'}
                  onChange={() => setMode('move')}
                />
                <span className="flex flex-1 flex-wrap items-center gap-2">
                  Move them to
                  <select
                    className="input py-1 text-sm"
                    value={target}
                    onChange={(e) => {
                      setTarget(e.target.value);
                      setMode('move');
                    }}
                    aria-label="Move pages to"
                  >
                    {others.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
              <label className="flex items-start gap-2 rounded-lg border border-zinc-200 p-2.5 has-checked:border-red-400 has-checked:bg-red-50/60 dark:border-zinc-700 dark:has-checked:border-red-500 dark:has-checked:bg-red-950/40">
                <input
                  type="radio"
                  name="delete-topic-mode"
                  className="mt-1"
                  checked={mode === 'delete'}
                  onChange={() => setMode('delete')}
                />
                <span>
                  Delete them too, with their notes
                  <span className="block text-xs text-zinc-500">
                    Gone for good once the Undo message disappears.
                  </span>
                </span>
              </label>
            </fieldset>
          </>
        )}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button
          ref={confirmButton}
          type="button"
          className={`btn ${DANGER_BUTTON}`}
          disabled={busy}
          onClick={() => void submit()}
        >
          {empty || mode === 'move'
            ? 'Delete topic'
            : `Delete topic and ${plural(counts.total, 'page')}`}
        </button>
      </div>
    </DialogShell>
  );
}
