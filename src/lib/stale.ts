import { DAY } from './dates';
import type { Task } from './types';

export function isSnoozed(task: Task, now: number): boolean {
  return task.snoozedUntil != null && task.snoozedUntil > now;
}

export function isOverdue(task: Task, now: number): boolean {
  return task.status === 'open' && task.deadline != null && task.deadline < now;
}

/**
 * A task needs review when it is open and either its deadline passed, its snooze ran out,
 * or nobody touched it for `staleAfterDays` (skipped when that is `null`). An active snooze
 * always wins.
 */
export function isStale(task: Task, now: number, staleAfterDays: number | null): boolean {
  if (task.status !== 'open') return false;
  if (task.snoozedUntil != null) return task.snoozedUntil <= now;
  if (isOverdue(task, now)) return true;
  return staleAfterDays != null && now - task.lastTouchedAt > staleAfterDays * DAY;
}

/** Oldest-touched first, so the most neglected tasks are reviewed first. */
export function staleQueue(tasks: Task[], now: number, staleAfterDays: number | null): Task[] {
  return tasks
    .filter((t) => isStale(t, now, staleAfterDays))
    .sort((a, b) => a.lastTouchedAt - b.lastTouchedAt);
}
