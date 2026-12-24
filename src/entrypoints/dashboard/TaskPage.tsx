import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { TagInput } from '@/components/tags';
import { EmptyState, Favicon, PriorityPicker, TopicDot } from '@/components/ui';
import { db } from '@/lib/db';
import {
  formatAgo,
  formatDate,
  formatDeadline,
  fromDateInputValue,
  toDateInputValue,
} from '@/lib/dates';
import { useTagCounts } from '@/lib/hooks';
import { isOverdue, isSnoozed, isStale } from '@/lib/stale';
import { setTags } from '@/lib/tags';
import {
  deleteTasks,
  findTaskByUrl,
  keepTask,
  markOpened,
  restoreTask,
  setStatus,
  snoozeTask,
  updateTasks,
} from '@/lib/tasks';
import { openUrl } from '@/lib/tabs';
import { KIND_LABELS, type Task, type TaskKind, type Topic } from '@/lib/types';
import { useConfirm } from './confirm';
import { TaskNotes } from './TaskNotes';
import { useToast } from './toast';
import { useCloseTask } from './useCloseTask';

function goBack() {
  if (window.history.length > 1) window.history.back();
  else window.location.hash = '#/next';
}

/** Everything about one saved page: details, stage, dates, intention and notes. */
export function TaskPage({
  id,
  topics,
  now,
  staleAfterDays,
}: {
  id: string;
  topics: Topic[];
  now: number;
  staleAfterDays: number | null;
}) {
  const task = useLiveQuery(() => db.tasks.get(id).then((t) => t ?? null), [id]);

  if (task === undefined) return null;
  if (task === null) {
    return (
      <EmptyState title="This entry no longer exists">
        It may have been deleted, or merged into another entry for the same page.{' '}
        <a className="underline" href="#/all">
          See all tasks
        </a>
      </EmptyState>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <button
        type="button"
        className="mb-4 text-sm text-zinc-500 hover:text-zinc-900 hover:underline dark:hover:text-zinc-100"
        onClick={goBack}
      >
        ← Back
      </button>
      <Details task={task} topics={topics} now={now} staleAfterDays={staleAfterDays} />
      <div className="mt-6 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <TaskNotes key={task.id} task={task} />
      </div>
    </div>
  );
}

const STATUS_STYLES: Record<Task['status'], string> = {
  open: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  done: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300',
  discarded: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
};

function statusLabel(task: Task) {
  if (task.status === 'open') return 'In your bucket';
  const verb = task.status === 'done' ? 'Done' : 'Discarded';
  return task.closedAt ? `${verb} ${formatDate(task.closedAt)}` : verb;
}

function Details({
  task,
  topics,
  now,
  staleAfterDays,
}: {
  task: Task;
  topics: Topic[];
  now: number;
  staleAfterDays: number | null;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const closeTask = useCloseTask();
  const tagCounts = useTagCounts();
  const [title, setTitle] = useState(task.title);
  useEffect(() => setTitle(task.title), [task.title]);

  const open = task.status === 'open';
  const snoozed = isSnoozed(task, now);
  const overdue = isOverdue(task, now);
  const stale = isStale(task, now, staleAfterDays);
  const topic = topics.find((t) => t.id === task.topicId);

  async function reopen() {
    const { merged } = await setStatus([task.id], 'open');
    if (merged) {
      // This record was folded into the open entry for the same page; show that one instead.
      const survivor = await findTaskByUrl(task.url);
      toast('Merged into the open entry for the same page');
      if (survivor) window.location.replace(`#/task/${survivor.id}`);
    } else {
      toast('Back in your bucket');
    }
  }

  async function remove() {
    const ok = await confirm({
      title: 'Delete permanently?',
      message: (
        <>
          <strong className="font-medium text-zinc-900 dark:text-zinc-100">{task.title}</strong>
          {task.notes.length > 0 &&
            ` and its ${task.notes.length} note${task.notes.length === 1 ? '' : 's'}`}{' '}
          will be removed for good.
        </>
      ),
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    await deleteTasks([task.id]);
    toast('Deleted permanently', () => restoreTask(task));
    window.location.replace('#/archive');
  }

  async function snooze(days: number) {
    await snoozeTask(task.id, days);
    toast(`Snoozed for ${days === 7 ? 'a week' : 'a month'}`, () => restoreTask(task));
  }

  return (
    <article className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-start gap-3">
        <div className="mt-2">
          <Favicon url={task.url} src={task.favIconUrl} size={24} />
        </div>
        <div className="min-w-0 flex-1">
          <input
            className="-mx-2 w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-xl font-semibold hover:border-zinc-200 focus:border-zinc-300 dark:hover:border-zinc-700 dark:focus:border-zinc-600"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => {
              const next = title.trim();
              if (next && next !== task.title) void updateTasks([task.id], { title: next });
              else setTitle(task.title);
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            aria-label="Title"
          />
          <a
            href={task.url}
            onClick={(e) => {
              e.preventDefault();
              void openUrl(task.url);
              if (open) void markOpened(task.id);
            }}
            className="mt-0.5 block truncate text-sm text-indigo-600 hover:underline dark:text-indigo-400"
            title={task.url}
          >
            {task.url}
          </a>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 border-y border-zinc-200 py-3 dark:border-zinc-800">
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[task.status]}`}
        >
          {statusLabel(task)}
        </span>
        {snoozed && (
          <span className="text-xs text-zinc-500">
            snoozed until {formatDate(task.snoozedUntil!)}
          </span>
        )}
        {stale && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            needs review
          </span>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {open ? (
            <>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void closeTask(task, 'done')}
              >
                Mark done
              </button>
              {snoozed ? (
                <button type="button" className="btn btn-sm" onClick={() => void keepTask(task.id)}>
                  Unsnooze
                </button>
              ) : (
                <>
                  <button type="button" className="btn btn-sm" onClick={() => void snooze(7)}>
                    Snooze 1 week
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => void snooze(30)}>
                    Snooze 1 month
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => void closeTask(task, 'discarded')}
              >
                Discard
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => void reopen()}
              >
                Reopen
              </button>
              {task.status === 'discarded' ? (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void closeTask(task, 'done')}
                >
                  Mark done instead
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void closeTask(task, 'discarded')}
                >
                  Discard instead
                </button>
              )}
              <button type="button" className="btn btn-sm btn-danger" onClick={() => void remove()}>
                Delete permanently
              </button>
            </>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="label flex items-center gap-1.5">
            Topic {topic && <TopicDot color={topic.color} />}
            {topic && (
              <a
                href={`#/topic/${topic.id}`}
                className="ml-auto font-normal tracking-normal text-indigo-600 normal-case hover:underline dark:text-indigo-400"
              >
                Open topic →
              </a>
            )}
          </span>
          <select
            className="input w-full"
            value={task.topicId}
            onChange={(e) => void updateTasks([task.id], { topicId: e.target.value })}
          >
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="label">Type</span>
          <select
            className="input w-full"
            value={task.kind}
            onChange={(e) => void updateTasks([task.id], { kind: e.target.value as TaskKind })}
          >
            {Object.entries(KIND_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="space-y-1">
          <span className="label">Priority</span>
          <PriorityPicker
            value={task.priority}
            onChange={(priority) => void updateTasks([task.id], { priority })}
          />
        </div>
        <label className="space-y-1">
          <span className="label">
            Deadline
            {task.deadline != null && (
              <span
                className={`ml-2 normal-case ${overdue ? 'text-red-600 dark:text-red-400' : 'font-normal'}`}
              >
                {formatDeadline(task.deadline, now)}
              </span>
            )}
          </span>
          <input
            type="date"
            className="input w-full"
            value={toDateInputValue(task.deadline)}
            onChange={(e) =>
              void updateTasks([task.id], { deadline: fromDateInputValue(e.target.value) })
            }
          />
        </label>
        <div className="space-y-1 sm:col-span-2">
          <span className="label">Tags</span>
          <TagInput
            value={task.tags}
            onChange={(tags) => void setTags(task.id, tags)}
            suggestions={tagCounts?.map((c) => c.tag) ?? []}
          />
        </div>
      </div>

      <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-xs text-zinc-500">
        <div>
          <dt className="inline">Saved </dt>
          <dd className="inline" title={formatDate(task.createdAt)}>
            {formatDate(task.createdAt)} ({formatAgo(task.createdAt, now)})
          </dd>
        </div>
        <div>
          <dt className="inline">Last touched </dt>
          <dd className="inline">{formatAgo(task.lastTouchedAt, now)}</dd>
        </div>
      </dl>
    </article>
  );
}
