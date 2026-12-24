import { useState } from 'react';
import { TagChip, TagInput } from '@/components/tags';
import { Favicon, KindIcon, PriorityBadge, TopicDot } from '@/components/ui';
import { db } from '@/lib/db';
import {
  formatAge,
  formatDate,
  formatDeadline,
  fromDateInputValue,
  toDateInputValue,
} from '@/lib/dates';
import { isOverdue, isSnoozed, isStale } from '@/lib/stale';
import { markOpened, restoreTask, snoozeTask, updateTasks } from '@/lib/tasks';
import { openUrl } from '@/lib/tabs';
import {
  KIND_LABELS,
  PRIORITY_LABELS,
  type Priority,
  type Task,
  type TaskKind,
  type Topic,
} from '@/lib/types';
import { hostnameOf } from '@/lib/url';
import { useNotesDrawer } from './NotesDrawer';
import { useCloseTask } from './useCloseTask';
import { useToast } from './toast';

interface Props {
  task: Task;
  topics: Topic[];
  now: number;
  staleAfterDays: number | null;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  /** Topic columns: hides the topic picker and squeezes the controls. */
  compact?: boolean;
  onTagClick: (tag: string) => void;
  /** Tags currently filtered on, highlighted in the row. */
  activeTags: string[];
  tagSuggestions: string[];
}

export function TaskRow({
  task,
  topics,
  now,
  staleAfterDays,
  selected,
  onToggleSelect,
  compact,
  onTagClick,
  activeTags,
  tagSuggestions,
}: Props) {
  const { openNotes } = useNotesDrawer();
  const [editing, setEditing] = useState(false);
  const topic = topics.find((t) => t.id === task.topicId);
  const stale = isStale(task, now, staleAfterDays);
  const overdue = isOverdue(task, now);
  const snoozed = isSnoozed(task, now);

  const closeTask = useCloseTask();
  const close = (status: 'done' | 'discarded') => closeTask(task, status);

  function open(e: React.MouseEvent) {
    e.preventDefault();
    void openUrl(task.url, !(e.metaKey || e.ctrlKey || e.button === 1));
    void markOpened(task.id);
  }

  return (
    <li
      className={`group rounded-lg border px-3 py-2.5 ${
        selected
          ? 'border-indigo-400 bg-indigo-50/60 dark:border-indigo-600 dark:bg-indigo-950/40'
          : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'
      }`}
    >
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          className="mt-1 size-4 shrink-0 accent-indigo-600"
          checked={selected}
          onChange={() => onToggleSelect(task.id)}
          aria-label="Select task"
        />
        <div className="mt-0.5">
          <Favicon url={task.url} src={task.favIconUrl} />
        </div>
        <div className="min-w-0 flex-1">
          <a
            href={task.url}
            onClick={open}
            onAuxClick={(e) => e.button === 1 && open(e)}
            className="line-clamp-2 font-medium break-words hover:text-indigo-600 hover:underline dark:hover:text-indigo-400"
            title={task.url}
          >
            {task.title}
          </a>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
            {compact && <PriorityBadge priority={task.priority} />}
            <span className="inline-flex items-center gap-1" title={KIND_LABELS[task.kind]}>
              <KindIcon kind={task.kind} />
              {hostnameOf(task.url)}
            </span>
            <span title={`Saved ${formatDate(task.createdAt)}`}>
              saved {formatAge(task.createdAt, now)}
            </span>
            {task.deadline != null && (
              <span
                className={overdue ? 'font-semibold text-red-600 dark:text-red-400' : ''}
                title={formatDate(task.deadline)}
              >
                due {formatDeadline(task.deadline, now)}
              </span>
            )}
            {snoozed && <span>snoozed until {formatDate(task.snoozedUntil!)}</span>}
            {task.notes.length > 0 && (
              <button
                type="button"
                className="inline-flex items-center gap-1 hover:text-zinc-900 hover:underline dark:hover:text-zinc-100"
                onClick={() => openNotes(task.id)}
              >
                <NotesIcon className="size-3.5" />
                {task.notes.length} note{task.notes.length === 1 ? '' : 's'}
              </button>
            )}
            {stale && (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                needs review
              </span>
            )}
          </div>
          {task.tags.length > 0 && !editing && (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {task.tags.map((tag) => (
                <TagChip
                  key={tag}
                  tag={tag}
                  active={activeTags.includes(tag)}
                  onClick={() => onTagClick(tag)}
                />
              ))}
            </div>
          )}
          {task.intention && !editing && (
            <p className="mt-1.5 line-clamp-2 text-xs whitespace-pre-wrap text-zinc-600 dark:text-zinc-300">
              <span className="font-medium text-zinc-500 dark:text-zinc-400">Why: </span>
              {task.intention}
            </p>
          )}
        </div>

        {!compact && (
          <div className="hidden shrink-0 items-center gap-2 md:flex">
            <select
              className="input py-1 text-xs"
              value={task.topicId}
              onChange={(e) => void updateTasks([task.id], { topicId: e.target.value })}
              aria-label="Topic"
            >
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <select
              className="input py-1 text-xs"
              value={task.priority}
              onChange={(e) =>
                void updateTasks([task.id], { priority: Number(e.target.value) as Priority })
              }
              aria-label="Priority"
            >
              {([1, 2, 3] as Priority[]).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ))}
            </select>
            <input
              type="date"
              className="input w-[8.5rem] py-1 text-xs"
              value={toDateInputValue(task.deadline)}
              onChange={(e) =>
                void updateTasks([task.id], { deadline: fromDateInputValue(e.target.value) })
              }
              aria-label="Deadline"
            />
          </div>
        )}

        <div className="flex shrink-0 items-center gap-0.5">
          <IconButton
            label={task.notes.length ? `Notes (${task.notes.length})` : 'Notes'}
            onClick={() => openNotes(task.id)}
            path={NOTES_ICON_PATH}
          />
          <IconButton label="Mark done" onClick={() => void close('done')} path="M5 12l5 5L20 7" />
          <IconButton
            label="Discard"
            onClick={() => void close('discarded')}
            path="M6 6l12 12M18 6L6 18"
          />
          <IconButton
            label={editing ? 'Close editor' : 'Edit'}
            onClick={() => setEditing((v) => !v)}
            path="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"
          />
        </div>
      </div>
      {editing && (
        <Editor
          task={task}
          topics={topics}
          topic={topic}
          tagSuggestions={tagSuggestions}
          onDone={() => setEditing(false)}
        />
      )}
    </li>
  );
}

const NOTES_ICON_PATH = 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5';

function NotesIcon({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={NOTES_ICON_PATH} />
    </svg>
  );
}

function IconButton({
  label,
  onClick,
  path,
}: {
  label: string;
  onClick: () => void;
  path: string;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
    >
      <svg
        viewBox="0 0 24 24"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={path} />
      </svg>
    </button>
  );
}

function Editor({
  task,
  topics,
  topic,
  tagSuggestions,
  onDone,
}: {
  task: Task;
  topics: Topic[];
  topic?: Topic;
  tagSuggestions: string[];
  onDone: () => void;
}) {
  const toast = useToast();
  const { openNotes } = useNotesDrawer();
  const [title, setTitle] = useState(task.title);
  const [intention, setIntention] = useState(task.intention ?? '');
  const [kind, setKind] = useState<TaskKind>(task.kind);
  const [topicId, setTopicId] = useState(task.topicId);
  const [priority, setPriority] = useState<Priority>(task.priority);
  const [deadline, setDeadline] = useState(task.deadline);
  const [tags, setTags] = useState(task.tags);

  async function save() {
    await updateTasks([task.id], {
      title: title.trim() || task.url,
      intention: intention.trim() || undefined,
      kind,
      topicId,
      priority,
      deadline,
      tags,
    });
    onDone();
  }

  async function snooze(days: number) {
    const before = await db.tasks.get(task.id);
    await snoozeTask(task.id, days);
    toast(`Snoozed for ${days === 7 ? 'a week' : 'a month'}`, () => before && restoreTask(before));
    onDone();
  }

  return (
    <div className="mt-3 grid gap-3 border-t border-zinc-200 pt-3 sm:grid-cols-2 dark:border-zinc-800">
      <label className="space-y-1 sm:col-span-2">
        <span className="label">Title</span>
        <input className="input w-full" value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <div className="space-y-1 sm:col-span-2">
        <span className="label">Tags</span>
        <TagInput value={tags} onChange={setTags} suggestions={tagSuggestions} />
      </div>
      <label className="space-y-1 sm:col-span-2">
        <span className="label">Why I saved this</span>
        <textarea
          className="input w-full"
          rows={3}
          value={intention}
          onChange={(e) => setIntention(e.target.value)}
        />
      </label>
      <label className="space-y-1">
        <span className="label flex items-center gap-1.5">
          Topic{' '}
          {topic && <TopicDot color={topics.find((t) => t.id === topicId)?.color ?? topic.color} />}
        </span>
        <select
          className="input w-full"
          value={topicId}
          onChange={(e) => setTopicId(e.target.value)}
        >
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1">
        <span className="label">Priority</span>
        <select
          className="input w-full"
          value={priority}
          onChange={(e) => setPriority(Number(e.target.value) as Priority)}
        >
          {([1, 2, 3] as Priority[]).map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-1">
        <span className="label">Deadline</span>
        <input
          type="date"
          className="input w-full"
          value={toDateInputValue(deadline)}
          onChange={(e) => setDeadline(fromDateInputValue(e.target.value))}
        />
      </label>
      <label className="space-y-1">
        <span className="label">Type</span>
        <select
          className="input w-full"
          value={kind}
          onChange={(e) => setKind(e.target.value as TaskKind)}
        >
          {Object.entries(KIND_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => void save()}>
          Save
        </button>
        <button type="button" className="btn btn-sm" onClick={onDone}>
          Cancel
        </button>
        <a className="btn btn-sm btn-ghost" href={`#/task/${task.id}`}>
          Full page ↗
        </a>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => openNotes(task.id)}>
          {task.notes.length ? `Open notes (${task.notes.length})` : 'Open notes & learnings'}
        </button>
        <span className="ml-auto text-xs text-zinc-500">Snooze:</span>
        <button type="button" className="btn btn-sm" onClick={() => void snooze(7)}>
          1 week
        </button>
        <button type="button" className="btn btn-sm" onClick={() => void snooze(30)}>
          1 month
        </button>
      </div>
    </div>
  );
}
