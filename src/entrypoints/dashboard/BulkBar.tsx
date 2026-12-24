import { useId, useState } from 'react';
import { db } from '@/lib/db';
import { addTags, normalizeTag, removeTag } from '@/lib/tags';
import { setStatus, updateTasks } from '@/lib/tasks';
import { PRIORITY_LABELS, type Priority, type Task, type Topic } from '@/lib/types';
import { useConfirm } from './confirm';
import { useToast } from './toast';

export function BulkBar({
  ids,
  topics,
  tagSuggestions,
  selectedTags,
  onClear,
  onSelectAll,
  total,
}: {
  ids: string[];
  topics: Topic[];
  tagSuggestions: string[];
  /** Tags present on at least one selected task. */
  selectedTags: string[];
  onClear: () => void;
  onSelectAll: () => void;
  total: number;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const count = `${ids.length} task${ids.length === 1 ? '' : 's'}`;
  const tagListId = useId();
  const [newTag, setNewTag] = useState('');

  /**
   * Runs a bulk change and offers to undo it by restoring the previous records. Tag changes keep
   * the selection so several tags can be applied in a row.
   */
  async function withUndo(label: string, action: () => Promise<unknown>, keepSelection = false) {
    const before = (await db.tasks.bulkGet(ids)).filter((t): t is Task => !!t);
    await action();
    if (!keepSelection) onClear();
    toast(`${label} ${before.length} task${before.length === 1 ? '' : 's'}`, () =>
      db.tasks.bulkPut(before).then(() => {}),
    );
  }

  return (
    <div className="sticky top-0 z-10 -mx-1 mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-sm shadow-sm dark:border-indigo-800 dark:bg-indigo-950">
      <span className="font-medium">{ids.length} selected</span>
      {ids.length < total && (
        <button
          type="button"
          className="text-xs text-indigo-700 hover:underline dark:text-indigo-300"
          onClick={onSelectAll}
        >
          Select all {total}
        </button>
      )}
      <span className="mx-1 h-4 w-px bg-indigo-200 dark:bg-indigo-800" />
      <select
        className="input py-1 text-xs"
        value=""
        onChange={(e) =>
          e.target.value &&
          void withUndo('Moved', () => updateTasks(ids, { topicId: e.target.value }))
        }
        aria-label="Move to topic"
      >
        <option value="">Move to…</option>
        {topics.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </select>
      <select
        className="input py-1 text-xs"
        value=""
        onChange={(e) =>
          e.target.value &&
          void withUndo('Updated', () =>
            updateTasks(ids, { priority: Number(e.target.value) as Priority }),
          )
        }
        aria-label="Set priority"
      >
        <option value="">Priority…</option>
        {([1, 2, 3] as Priority[]).map((p) => (
          <option key={p} value={p}>
            {PRIORITY_LABELS[p]}
          </option>
        ))}
      </select>
      <form
        className="contents"
        onSubmit={(e) => {
          e.preventDefault();
          const tag = normalizeTag(newTag);
          if (!tag) return;
          setNewTag('');
          void withUndo(`Tagged #${tag} on`, () => addTags(ids, [tag]), true);
        }}
      >
        <input
          className="input w-32 py-1 text-xs"
          list={tagListId}
          placeholder="Add tag + Enter"
          value={newTag}
          onChange={(e) => setNewTag(e.target.value)}
          aria-label="Add tag to selected"
        />
        <datalist id={tagListId}>
          {tagSuggestions.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
      </form>
      {selectedTags.length > 0 && (
        <select
          className="input py-1 text-xs"
          value=""
          onChange={(e) => {
            const tag = e.target.value;
            if (tag) void withUndo(`Removed #${tag} from`, () => removeTag(ids, tag), true);
          }}
          aria-label="Remove tag from selected"
        >
          <option value="">Remove tag…</option>
          {selectedTags.map((t) => (
            <option key={t} value={t}>
              #{t}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        className="btn btn-sm"
        onClick={async () => {
          const ok = await confirm({
            title: `Mark ${count} as done?`,
            message: 'They move to the Archive.',
            confirmLabel: 'Mark done',
          });
          if (ok) void withUndo('Completed', () => setStatus(ids, 'done'));
        }}
      >
        Mark done
      </button>
      <button
        type="button"
        className="btn btn-sm btn-danger"
        onClick={async () => {
          const ok = await confirm({
            title: `Discard ${count}?`,
            message: 'They move to the Archive. You can restore them from there.',
            confirmLabel: 'Discard',
            danger: true,
          });
          if (ok) void withUndo('Discarded', () => setStatus(ids, 'discarded'));
        }}
      >
        Discard
      </button>
      <button type="button" className="btn btn-sm btn-ghost ml-auto" onClick={onClear}>
        Clear selection
      </button>
    </div>
  );
}
