import { useEffect, useState } from 'react';
import { Favicon, KindIcon, PriorityBadge, TopicDot } from '@/components/ui';
import { formatDeadline } from '@/lib/dates';
import { isOverdue, isStale } from '@/lib/stale';
import { markOpened } from '@/lib/tasks';
import { openUrl } from '@/lib/tabs';
import type { Task, Topic } from '@/lib/types';
import { hostnameOf } from '@/lib/url';
import { DeleteTopicButton } from './DeleteTopic';

const EXPANDED_KEY = 'tabbucket:topics-expanded';

function loadExpanded(): Set<string> {
  try {
    const raw = localStorage.getItem(EXPANDED_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function saveExpanded(ids: Set<string>) {
  try {
    localStorage.setItem(EXPANDED_KEY, JSON.stringify([...ids]));
  } catch {
    // Not remembered this time; the board still works.
  }
}

/**
 * The Topics screen: one row per topic, compact (name, counts, actions) until expanded to show
 * its pages as cards in a horizontally scrolling strip. Click a card for the page's details, the
 * ↗ to open the website itself.
 *
 * Which topics are expanded is remembered on this device. While filtering, matching topics are
 * shown expanded (collapsing one only lasts until the filter is cleared).
 */
export function TopicsBoard({
  topics,
  tasks,
  now,
  staleAfterDays,
  filtering,
  toolbarStart,
}: {
  topics: Topic[];
  /** Already filtered. */
  tasks: Task[];
  now: number;
  staleAfterDays: number | null;
  /** While filtering, topics without matches are left out and matches start expanded. */
  filtering: boolean;
  /** Shown at the start of the toolbar row, before "Expand all / Collapse all". */
  toolbarStart?: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(loadExpanded);
  const [collapsedWhileFiltering, setCollapsedWhileFiltering] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!filtering) setCollapsedWhileFiltering(new Set());
  }, [filtering]);

  const rows = topics
    .map((topic) => ({
      topic,
      pages: tasks
        .filter((t) => t.topicId === topic.id)
        .sort(
          (a, b) =>
            a.priority - b.priority ||
            (a.deadline ?? Infinity) - (b.deadline ?? Infinity) ||
            a.createdAt - b.createdAt,
        ),
    }))
    .filter((row) => !filtering || row.pages.length > 0);

  const expandable = rows.filter((r) => r.pages.length > 0).map((r) => r.topic.id);
  const isExpanded = (id: string) =>
    filtering ? !collapsedWhileFiltering.has(id) : expanded.has(id);
  const anyExpanded = expandable.some(isExpanded);
  const anyCollapsed = expandable.some((id) => !isExpanded(id));

  function setMany(ids: string[], open: boolean) {
    if (filtering) {
      setCollapsedWhileFiltering((prev) => {
        const next = new Set(prev);
        for (const id of ids) {
          if (open) next.delete(id);
          else next.add(id);
        }
        return next;
      });
      return;
    }
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (open) next.add(id);
        else next.delete(id);
      }
      saveExpanded(next);
      return next;
    });
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start gap-2">
        {toolbarStart}
        {expandable.length > 0 && (
          <div className="ml-auto flex gap-1">
            <button
              type="button"
              className="btn btn-sm"
              disabled={!anyCollapsed}
              onClick={() => setMany(expandable, true)}
            >
              Expand all
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!anyExpanded}
              onClick={() => setMany(expandable, false)}
            >
              Collapse all
            </button>
          </div>
        )}
      </div>

      <div className="space-y-2">
        {rows.map(({ topic, pages }) => (
          <TopicRow
            key={topic.id}
            topic={topic}
            topics={topics}
            pages={pages}
            open={pages.length > 0 && isExpanded(topic.id)}
            onToggle={() => setMany([topic.id], !isExpanded(topic.id))}
            now={now}
            staleAfterDays={staleAfterDays}
          />
        ))}
      </div>
    </div>
  );
}

function TopicRow({
  topic,
  topics,
  pages,
  open,
  onToggle,
  now,
  staleAfterDays,
}: {
  topic: Topic;
  topics: Topic[];
  pages: Task[];
  open: boolean;
  onToggle: () => void;
  now: number;
  staleAfterDays: number | null;
}) {
  const overdue = pages.filter((t) => isOverdue(t, now)).length;
  // Overdue pages also count as needing review; list each page under one label only.
  const review = pages.filter((t) => !isOverdue(t, now) && isStale(t, now, staleAfterDays)).length;
  const stripId = `topic-strip-${topic.id}`;

  return (
    <section
      className={`rounded-xl bg-zinc-100/70 px-3 pt-2 dark:bg-zinc-900/50 ${open ? 'pb-1' : 'pb-2'}`}
      aria-label={topic.name}
    >
      <div className="flex items-baseline gap-2 px-1">
        {pages.length > 0 ? (
          <button
            type="button"
            className="-mx-1 flex min-w-0 shrink-0 items-baseline gap-2 rounded px-1 text-left hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60"
            aria-expanded={open}
            aria-controls={stripId}
            title={open ? 'Hide pages' : 'Show pages'}
            onClick={onToggle}
          >
            <Chevron open={open} />
            <TopicDot color={topic.color} className="size-2.5 self-center" />
            <h2 className="text-sm font-semibold">{topic.name}</h2>
            <span className="text-xs text-zinc-500">
              {pages.length} page{pages.length === 1 ? '' : 's'}
            </span>
          </button>
        ) : (
          <span className="flex shrink-0 items-baseline gap-2">
            {/* Keeps names aligned with expandable rows. */}
            <span className="w-3" aria-hidden />
            <TopicDot color={topic.color} className="size-2.5 self-center" />
            <h2 className="text-sm font-semibold">{topic.name}</h2>
            <span className="text-xs text-zinc-500">No pages yet</span>
          </span>
        )}
        {overdue > 0 && (
          <span className="shrink-0 text-xs font-semibold text-red-600 dark:text-red-400">
            {overdue} overdue
          </span>
        )}
        {review > 0 && (
          <span className="shrink-0 rounded bg-amber-100 px-1 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            {review} to review
          </span>
        )}
        {topic.goal && (
          <span
            className="min-w-0 truncate text-xs text-zinc-600 dark:text-zinc-400"
            title={topic.goal}
          >
            · {topic.goal}
          </span>
        )}
        <span className="ml-auto flex shrink-0 items-baseline gap-3 text-xs">
          {topics.length > 1 && (
            <DeleteTopicButton
              topic={topic}
              topics={topics}
              className="text-zinc-500 hover:text-red-600 hover:underline dark:hover:text-red-400"
            />
          )}
          <a
            href={`#/topic/${topic.id}`}
            className="text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Open →
          </a>
        </span>
      </div>

      {open && (
        <div
          id={stripId}
          className="mt-2 flex snap-x gap-3 overflow-x-auto pb-2.5"
          data-testid="topic-strip"
        >
          {pages.map((task) => (
            <PageCard key={task.id} task={task} now={now} staleAfterDays={staleAfterDays} />
          ))}
        </div>
      )}
    </section>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 12 12"
      className={`size-3 shrink-0 self-center text-zinc-500 transition-transform ${open ? 'rotate-90' : ''}`}
      aria-hidden
    >
      <path
        d="M4.5 2.5 8 6l-3.5 3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PageCard({
  task,
  now,
  staleAfterDays,
}: {
  task: Task;
  now: number;
  staleAfterDays: number | null;
}) {
  const overdue = isOverdue(task, now);
  const stale = isStale(task, now, staleAfterDays);

  return (
    <article className="relative flex h-36 w-60 shrink-0 snap-start flex-col rounded-lg border border-zinc-200 bg-white p-3 transition-shadow hover:border-indigo-300 hover:shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-indigo-700">
      <div className="flex items-start gap-2 pr-5">
        <span className="mt-0.5">
          <Favicon url={task.url} src={task.favIconUrl} />
        </span>
        {/* The whole card is clickable through this link (it stretches over the card). */}
        <a
          href={`#/task/${task.id}`}
          className="line-clamp-2 text-sm leading-snug font-medium break-words after:absolute after:inset-0 after:rounded-lg"
          title={task.title}
        >
          {task.title}
        </a>
      </div>
      <p className="mt-1 flex items-center gap-1 truncate text-xs text-zinc-500">
        <KindIcon kind={task.kind} className="size-3" />
        {hostnameOf(task.url)}
      </p>
      {task.intention && (
        <p className="mt-1 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">
          <span className="font-medium">Why:</span> {task.intention}
        </p>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2 text-[11px] text-zinc-500">
        <PriorityBadge priority={task.priority} />
        {task.deadline != null && (
          <span className={overdue ? 'font-semibold text-red-600 dark:text-red-400' : ''}>
            due {formatDeadline(task.deadline, now)}
          </span>
        )}
        {task.notes.length > 0 && (
          <span>
            {task.notes.length} note{task.notes.length === 1 ? '' : 's'}
          </span>
        )}
        {task.tags.slice(0, 2).map((tag) => (
          <span key={tag} className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">
            #{tag}
          </span>
        ))}
        {task.tags.length > 2 && <span>+{task.tags.length - 2}</span>}
        {stale && (
          <span className="rounded bg-amber-100 px-1 font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            review
          </span>
        )}
      </div>
      <button
        type="button"
        className="absolute top-2 right-2 z-10 rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        title={`Open ${task.url}`}
        aria-label={`Open website: ${task.title}`}
        onClick={(e) => {
          void openUrl(task.url, !(e.metaKey || e.ctrlKey));
          void markOpened(task.id);
        }}
      >
        ↗
      </button>
    </article>
  );
}
