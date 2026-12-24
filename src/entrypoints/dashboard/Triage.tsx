import { useEffect, useMemo, useRef, useState } from 'react';
import { TagInput } from '@/components/tags';
import { EmptyState, Favicon, KindIcon, PriorityPicker, TopicLabel } from '@/components/ui';
import { formatAgo, formatDate, formatDateTime, formatDeadline } from '@/lib/dates';
import { isTypingTarget, useTagCounts } from '@/lib/hooks';
import { isOverdue, staleQueue } from '@/lib/stale';
import { setTags } from '@/lib/tags';
import { keepTask, markOpened, restoreTask, setStatus, snoozeTask, updateTasks } from '@/lib/tasks';
import { openDashboardInNewTab, openUrl } from '@/lib/tabs';
import { KIND_LABELS, type Priority, type Task, type Topic } from '@/lib/types';
import { hostnameOf } from '@/lib/url';
import { useNotesDrawer } from './NotesDrawer';

type Outcome = 'opened' | 'kept' | 'snoozed' | 'discarded' | 'done';

const OUTCOME_LABELS: Record<Outcome, string> = {
  opened: 'opened',
  kept: 'kept',
  snoozed: 'snoozed',
  discarded: 'discarded',
  done: 'done',
};

const OUTCOME_STYLES: Record<Outcome, string> = {
  opened: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300',
  kept: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  snoozed: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  done: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300',
  discarded: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
};

interface Step {
  before: Task;
  outcome: Outcome;
  /** Queue position of the task acted on, restored on undo. */
  position: number;
}

export function Triage({
  tasks,
  topics,
  now,
  staleAfterDays,
}: {
  tasks: Task[];
  topics: Topic[];
  now: number;
  staleAfterDays: number | null;
}) {
  // A snapshot of the tasks to review, so the list doesn't reshuffle while you act on it.
  const [queue, setQueue] = useState<Task[] | null>(null);
  /** Index into the queue; `queue.length` means "past the end". */
  const [cursor, setCursor] = useState(0);
  /** Actions taken, for undo and for the outcome badges. Navigating isn't recorded. */
  const [history, setHistory] = useState<Step[]>([]);
  /** A done/discarded item picked from the list, shown instead of the card. */
  const [peekId, setPeekId] = useState<string | null>(null);
  const tagCounts = useTagCounts();
  const { openNotes, openTaskId } = useNotesDrawer();

  useEffect(() => {
    if (queue === null) setQueue(staleQueue(tasks, Date.now(), staleAfterDays));
  }, [queue, tasks, staleAfterDays]);

  // Keep, snooze, done and discard resolve an item; opening it is only a look. The badge shows the
  // latest resolution, or "opened" if the item was only opened.
  const { outcomes, resolved } = useMemo(() => {
    const outcomes: Record<string, Outcome> = {};
    const resolved = new Set<string>();
    for (const { before, outcome } of history) {
      if (outcome === 'opened') {
        if (!resolved.has(before.id)) outcomes[before.id] = 'opened';
      } else {
        outcomes[before.id] = outcome;
        resolved.add(before.id);
      }
    }
    return { outcomes, resolved };
  }, [history]);

  // Only tasks that are still open can be shown on the card; done/discarded ones are skipped.
  const isOpen = (i: number) => !!queue?.[i] && tasks.some((t) => t.id === queue[i]!.id);
  const position = queue ? queue.findIndex((_, i) => i >= cursor && isOpen(i)) : -1;
  const current = position >= 0 ? tasks.find((t) => t.id === queue![position]!.id) : undefined;
  const prevIndex = (() => {
    if (!queue) return -1;
    for (let i = (position >= 0 ? position : queue.length) - 1; i >= 0; i--)
      if (isOpen(i)) return i;
    return -1;
  })();

  const goNext = () => {
    setPeekId(null);
    if (position >= 0) setCursor(position + 1);
  };
  const goPrev = () => {
    setPeekId(null);
    if (prevIndex >= 0) setCursor(prevIndex);
  };

  /** From the list: open items go on the card; closed ones get a small panel with "Reopen". */
  function select(index: number) {
    if (isOpen(index)) {
      setPeekId(null);
      setCursor(index);
    } else {
      setPeekId(queue![index]!.id);
    }
  }

  async function reopenPeeked() {
    if (!peekId || !queue) return;
    await setStatus([peekId], 'open');
    // Reopening replaces the earlier decision on this item.
    setHistory((h) => h.filter((s) => s.before.id !== peekId));
    setCursor(queue.findIndex((t) => t.id === peekId));
    setPeekId(null);
  }

  /**
   * Opens the saved page from the card (title or favicon). Unlike the "Open in background"
   * action, it stays on this card so you can decide after looking at the page.
   */
  async function openFromCard(e: React.MouseEvent) {
    e.preventDefault();
    if (!current) return;
    const before = current;
    await openUrl(current.url, !(e.metaKey || e.ctrlKey || e.button === 1));
    await markOpened(current.id);
    setHistory((h) => [...h, { before, outcome: 'opened', position }]);
  }

  async function act(outcome: Outcome, snoozeDays = 7) {
    if (!current) return;
    const before = current;
    switch (outcome) {
      case 'opened':
        await openUrl(current.url, false);
        await markOpened(current.id);
        break;
      case 'kept':
        await keepTask(current.id);
        break;
      case 'snoozed':
        await snoozeTask(current.id, snoozeDays);
        break;
      case 'discarded':
      case 'done':
        await setStatus([current.id], outcome);
        break;
    }
    setHistory((h) => [...h, { before, outcome, position }]);
    // Continue with the next item that still needs a decision (or the end screen). Only ever move
    // forward: arrow keys pressed while the change was saving already moved on.
    const target = nextUndecided(position, outcome === 'opened' ? null : before.id);
    setCursor((c) => Math.max(c, target));
  }

  /** First open, undecided item after `from`, else `queue.length` (the end screen). */
  function nextUndecided(from: number, justDecided: string | null) {
    const i = queue!.findIndex(
      (t, idx) => idx > from && isOpen(idx) && !resolved.has(t.id) && t.id !== justDecided,
    );
    return i >= 0 ? i : queue!.length;
  }

  async function undo() {
    const last = history[history.length - 1];
    if (!last) return;
    await restoreTask(last.before);
    setHistory((h) => h.slice(0, -1));
    setCursor(last.position);
    setPeekId(null);
  }

  async function setPriority(p: Priority) {
    if (current) await updateTasks([current.id], { priority: p });
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTypingTarget(e.target) || e.altKey || openTaskId) return;
      if (peekId && e.key === 'Escape') {
        setPeekId(null);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        e.preventDefault();
        void undo();
        return;
      }
      if (e.metaKey || e.ctrlKey) return;
      const key = e.key.toLowerCase();
      if (key === 'u') void undo();
      else if (key === 'arrowleft' || key === 'h') goPrev();
      else if (key === 'arrowright' || key === 'j') goNext();
      if (!current || peekId) return;
      if (key === 'o') void act('opened');
      else if (key === 'k') void act('kept');
      else if (key === 's') void act('snoozed');
      else if (key === 'm') void act('snoozed', 30);
      else if (key === 'd') void act('discarded');
      else if (key === 'x') void act('done');
      else if (key === 'n') {
        e.preventDefault(); // don't type "n" into the notes field that opens
        openNotes(current.id);
      } else if (key === '1' || key === '2' || key === '3')
        void setPriority(Number(key) as Priority);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (queue === null) return null;

  const restart = (all: boolean) => {
    setHistory([]);
    setCursor(0);
    setQueue(
      all
        ? [...tasks].sort((a, b) => a.lastTouchedAt - b.lastTouchedAt)
        : staleQueue(tasks, Date.now(), staleAfterDays),
    );
  };

  if (queue.length === 0) {
    return (
      <EmptyState title="Nothing needs review">
        <p>
          {staleAfterDays == null
            ? 'Tasks show up here when their deadline passes or their snooze runs out.'
            : `Tasks show up here when nobody has touched them for ${staleAfterDays} days, their deadline passes, or their snooze runs out.`}
        </p>
        {tasks.length > 0 && (
          <button type="button" className="btn btn-sm mt-3" onClick={() => restart(true)}>
            Review all {tasks.length} open tasks anyway
          </button>
        )}
      </EmptyState>
    );
  }

  const overview = (
    <ReviewList
      queue={queue}
      tasks={tasks}
      outcomes={outcomes}
      reviewedCount={queue.filter((t) => resolved.has(t.id)).length}
      position={position}
      peekId={peekId}
      now={now}
      onSelect={select}
    />
  );

  if (peekId) {
    const snapshot = queue.find((t) => t.id === peekId)!;
    const outcome = outcomes[peekId];
    return (
      <ReviewLayout overview={overview}>
        <article className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-start gap-3">
            <div className="mt-1">
              <Favicon url={snapshot.url} src={snapshot.favIconUrl} size={24} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg leading-snug font-semibold break-words text-zinc-500">
                {snapshot.title}
              </h2>
              <p className="mt-0.5 truncate text-sm text-zinc-500">{hostnameOf(snapshot.url)}</p>
            </div>
          </div>
          <p className="mt-4 text-sm">
            {outcome === 'done'
              ? 'You marked this as done in this review.'
              : outcome === 'discarded'
                ? 'You discarded this in this review.'
                : 'This was closed elsewhere since the review started.'}{' '}
            It's in the Archive now.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => void reopenPeeked()}>
              Reopen and review it
            </button>
            <button type="button" className="btn" onClick={() => setPeekId(null)}>
              Back {current ? 'to the current item' : 'to the summary'}{' '}
              <span className="kbd">Esc</span>
            </button>
          </div>
        </article>
      </ReviewLayout>
    );
  }

  if (!current) {
    const counts = Object.values(outcomes).reduce<Partial<Record<Outcome, number>>>((acc, o) => {
      acc[o] = (acc[o] ?? 0) + 1;
      return acc;
    }, {});
    const unreviewed = queue.findIndex((t, i) => isOpen(i) && !resolved.has(t.id));
    const unreviewedCount = queue.filter((t, i) => isOpen(i) && !resolved.has(t.id)).length;
    return (
      <ReviewLayout overview={overview}>
        <EmptyState title={unreviewedCount ? 'End of the list' : 'Review complete'}>
          <p>
            {(Object.keys(OUTCOME_LABELS) as Outcome[])
              .filter((o) => counts[o])
              .map((o) => `${counts[o]} ${o === 'opened' ? 'only opened' : OUTCOME_LABELS[o]}`)
              .join(' · ') || 'No changes made.'}
          </p>
          {unreviewedCount > 0 && (
            <p className="mt-1">
              {unreviewedCount} item{unreviewedCount === 1 ? '' : 's'} not reviewed yet.
            </p>
          )}
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {unreviewedCount > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => setCursor(unreviewed)}
              >
                Review the {unreviewedCount} remaining
              </button>
            )}
            {prevIndex >= 0 && (
              <button type="button" className="btn btn-sm" onClick={goPrev}>
                ‹ Back
              </button>
            )}
            {history.length > 0 && (
              <button type="button" className="btn btn-sm" onClick={() => void undo()}>
                Undo last
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={() => restart(false)}>
              Check again
            </button>
            {!unreviewedCount && (
              <a className="btn btn-sm btn-primary" href="#/next">
                Go to Up next
              </a>
            )}
          </div>
        </EmptyState>
      </ReviewLayout>
    );
  }

  const topic = topics.find((t) => t.id === current.topicId);
  const overdue = isOverdue(current, now);

  const reviewedCount = queue.filter((t) => resolved.has(t.id)).length;

  return (
    <ReviewLayout overview={overview}>
      <div className="mb-3 flex items-center gap-2 text-sm text-zinc-500">
        <button
          type="button"
          className="btn btn-sm"
          disabled={prevIndex < 0}
          onClick={goPrev}
          title="Previous item (←)"
        >
          ‹ Previous
        </button>
        <span className="px-1" aria-live="polite">
          {position + 1} of {queue.length}
        </span>
        <button type="button" className="btn btn-sm" onClick={goNext} title="Next item (→)">
          Next ›
        </button>
        <button
          type="button"
          className="ml-auto hover:underline disabled:opacity-40"
          disabled={history.length === 0}
          onClick={() => void undo()}
        >
          Undo <span className="kbd">U</span>
        </button>
      </div>
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
        <div
          className="h-full bg-indigo-500 transition-all"
          style={{ width: `${(reviewedCount / queue.length) * 100}%` }}
        />
      </div>

      <article className="rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-start gap-3">
          <a
            href={current.url}
            onClick={(e) => void openFromCard(e)}
            onAuxClick={(e) => e.button === 1 && void openFromCard(e)}
            className="mt-1 shrink-0"
            tabIndex={-1}
            aria-hidden
          >
            <Favicon url={current.url} src={current.favIconUrl} size={24} />
          </a>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg leading-snug font-semibold break-words">
              <a
                href={current.url}
                onClick={(e) => void openFromCard(e)}
                onAuxClick={(e) => e.button === 1 && void openFromCard(e)}
                className="hover:text-indigo-600 hover:underline dark:hover:text-indigo-400"
                title={`Open ${current.url}`}
              >
                {current.title}
                <span aria-hidden className="ml-1.5 text-base text-zinc-400">
                  ↗
                </span>
              </a>
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-zinc-500">
              <KindIcon kind={current.kind} />
              {KIND_LABELS[current.kind]} ·{' '}
              <a
                href={current.url}
                onClick={(e) => void openFromCard(e)}
                className="truncate hover:underline"
              >
                {hostnameOf(current.url)}
              </a>
              <span aria-hidden>·</span>
              <button
                type="button"
                className="hover:underline"
                onClick={() => void openDashboardInNewTab(`#/task/${current.id}`)}
                title="Open this entry's page in a new tab (your review stays here)"
              >
                Details ↗
              </button>
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm shrink-0"
            onClick={(e) => void openFromCard(e)}
            title="Open the saved page in a new tab"
          >
            Open page
          </button>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="label">Topic</dt>
            <dd className="mt-0.5">
              <TopicLabel topic={topic} />
            </dd>
          </div>
          <div>
            <dt className="label">Saved</dt>
            <dd className="mt-0.5" title={formatDate(current.createdAt)}>
              {formatAgo(current.createdAt, now)}
            </dd>
          </div>
          <div>
            <dt className="label">Last touched</dt>
            <dd className="mt-0.5" title={formatDate(current.lastTouchedAt)}>
              {formatAgo(current.lastTouchedAt, now)}
            </dd>
          </div>
          <div>
            <dt className="label">Deadline</dt>
            <dd
              className={`mt-0.5 ${overdue ? 'font-semibold text-red-600 dark:text-red-400' : ''}`}
            >
              {current.deadline != null ? formatDeadline(current.deadline, now) : '—'}
            </dd>
          </div>
        </dl>

        {current.intention && (
          <div className="mt-4 rounded-md bg-zinc-50 p-3 text-sm dark:bg-zinc-800/60">
            <p className="label mb-1">Why I saved this</p>
            <p className="whitespace-pre-wrap">{current.intention}</p>
          </div>
        )}
        {current.notes.length > 0 && (
          <div className="mt-3 rounded-md border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            <p className="label mb-1">
              Latest note · {formatDateTime(current.notes[current.notes.length - 1]!.createdAt)}
            </p>
            <p className="line-clamp-3 whitespace-pre-wrap">
              {current.notes[current.notes.length - 1]!.text}
            </p>
          </div>
        )}
        <button
          type="button"
          className="mt-3 text-sm text-indigo-600 hover:underline dark:text-indigo-400"
          onClick={() => openNotes(current.id)}
        >
          {current.notes.length
            ? `All ${current.notes.length} note${current.notes.length === 1 ? '' : 's'}`
            : 'Add a note'}{' '}
          <span className="kbd">N</span>
        </button>

        <div className="mt-5 flex items-center gap-3">
          <span className="label">Priority</span>
          <PriorityPicker value={current.priority} onChange={(p) => void setPriority(p)} showKeys />
        </div>
        <div className="mt-3 flex items-start gap-3">
          <span className="label pt-2">Tags</span>
          <TagInput
            key={current.id}
            className="flex-1"
            value={current.tags}
            onChange={(tags) => void setTags(current.id, tags)}
            suggestions={tagCounts?.map((c) => c.tag) ?? []}
          />
        </div>
      </article>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <TriageButton label="Open in background" k="O" onClick={() => void act('opened')} />
        <TriageButton label="Keep, still relevant" k="K" onClick={() => void act('kept')} />
        <TriageButton label="Mark done" k="X" onClick={() => void act('done')} />
        <TriageButton label="Snooze 1 week" k="S" onClick={() => void act('snoozed')} />
        <TriageButton label="Snooze 1 month" k="M" onClick={() => void act('snoozed', 30)} />
        <TriageButton label="Discard" k="D" danger onClick={() => void act('discarded')} />
      </div>
      <p className="mt-3 text-center text-xs text-zinc-500">
        <span className="kbd">←</span> <span className="kbd">→</span> move between items without
        changing them
      </p>
    </ReviewLayout>
  );
}

function ReviewLayout({
  overview,
  children,
}: {
  overview: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-6xl items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">{children}</div>
      {overview}
    </div>
  );
}

/** Every item in this review round, with what you decided; click one to jump to it. */
function ReviewList({
  queue,
  tasks,
  outcomes,
  reviewedCount,
  position,
  peekId,
  now,
  onSelect,
}: {
  queue: Task[];
  tasks: Task[];
  outcomes: Record<string, Outcome>;
  /** Items with a real decision (keep, snooze, done, discard); opening alone doesn't count. */
  reviewedCount: number;
  position: number;
  peekId: string | null;
  now: number;
  onSelect: (index: number) => void;
}) {
  const currentItem = useRef<HTMLLIElement>(null);
  // Braces matter: newer Chrome returns a Promise from scrollIntoView, which React would
  // otherwise treat as the effect's cleanup function.
  useEffect(() => {
    currentItem.current?.scrollIntoView({ block: 'nearest' });
  }, [position, peekId]);

  return (
    <aside className="lg:sticky lg:top-4" aria-label="Items up for review">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="label">Up for review ({queue.length})</h2>
        <span className="text-xs text-zinc-500">{reviewedCount} reviewed</span>
      </div>
      <ol className="max-h-[70vh] divide-y divide-zinc-200 overflow-y-auto rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
        {queue.map((snapshot, i) => {
          const live = tasks.find((t) => t.id === snapshot.id);
          const outcome = outcomes[snapshot.id];
          const isCurrent = peekId ? snapshot.id === peekId : i === position;
          return (
            <li key={snapshot.id} ref={isCurrent ? currentItem : undefined}>
              <button
                type="button"
                aria-current={isCurrent ? 'true' : undefined}
                title={live ? 'Show this item' : 'Show options for this item'}
                onClick={() => onSelect(i)}
                className={`group flex w-full items-start gap-2.5 px-3 py-2 text-left text-sm ${
                  isCurrent
                    ? 'bg-indigo-50 dark:bg-indigo-950/60'
                    : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                <span className="mt-0.5">
                  <Favicon url={snapshot.url} src={snapshot.favIconUrl} />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`line-clamp-2 ${live ? '' : 'text-zinc-400 line-through dark:text-zinc-500'} ${isCurrent ? 'font-medium' : ''}`}
                  >
                    {(live ?? snapshot).title}
                  </span>
                  <span className="text-xs text-zinc-500">
                    last touched {formatAgo(snapshot.lastTouchedAt, now)}
                  </span>
                </span>
                {outcome ? (
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium capitalize ${OUTCOME_STYLES[outcome]}`}
                  >
                    {OUTCOME_LABELS[outcome]}
                  </span>
                ) : (
                  !live && <span className="shrink-0 text-[11px] text-zinc-400">closed</span>
                )}
                <span
                  aria-hidden
                  className={`shrink-0 self-center text-zinc-400 ${isCurrent ? 'visible' : 'invisible group-hover:visible'}`}
                >
                  ›
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}

function TriageButton({
  label,
  k,
  onClick,
  danger,
}: {
  label: string;
  k: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      className={`btn justify-between py-2.5 ${danger ? 'btn-danger' : ''}`}
      onClick={onClick}
    >
      {label}
      <span className="kbd">{k}</span>
    </button>
  );
}
