import { DAY } from '@/lib/dates';
import { isOverdue, isSnoozed, isStale } from '@/lib/stale';
import { taskSearchText } from '@/lib/tasks';
import type { Priority, Task, TaskKind, Topic } from '@/lib/types';

export interface Filters {
  search: string;
  topicId: string | 'all';
  priority: Priority | 'all';
  kind: TaskKind | 'all';
  due: 'any' | 'overdue' | 'week' | 'has' | 'none';
  age: 'any' | '7' | '30' | '90';
  staleOnly: boolean;
  tags: string[];
  /** `all`: task must have every selected tag. `any`: at least one. */
  tagMode: 'all' | 'any';
}

export const EMPTY_FILTERS: Filters = {
  search: '',
  topicId: 'all',
  priority: 'all',
  kind: 'all',
  due: 'any',
  age: 'any',
  staleOnly: false,
  tags: [],
  tagMode: 'all',
};

export function isFiltering(f: Filters) {
  // tagMode alone doesn't filter anything.
  return JSON.stringify({ ...f, tagMode: 'all' }) !== JSON.stringify(EMPTY_FILTERS);
}

export function applyFilters(
  tasks: Task[],
  f: Filters,
  topics: Topic[],
  now: number,
  staleAfterDays: number | null,
): Task[] {
  const q = f.search.trim().toLowerCase();
  const topicName = new Map(topics.map((t) => [t.id, t.name.toLowerCase()]));
  return tasks.filter((t) => {
    if (f.topicId !== 'all' && t.topicId !== f.topicId) return false;
    if (f.priority !== 'all' && t.priority !== f.priority) return false;
    if (f.kind !== 'all' && t.kind !== f.kind) return false;
    if (f.due === 'overdue' && !isOverdue(t, now)) return false;
    if (f.due === 'week' && (t.deadline == null || t.deadline > now + 7 * DAY)) return false;
    if (f.due === 'has' && t.deadline == null) return false;
    if (f.due === 'none' && t.deadline != null) return false;
    if (f.age !== 'any' && now - t.createdAt < Number(f.age) * DAY) return false;
    if (f.staleOnly && !isStale(t, now, staleAfterDays)) return false;
    if (f.tags.length > 0) {
      const has = (tag: string) => t.tags.includes(tag);
      if (f.tagMode === 'all' ? !f.tags.every(has) : !f.tags.some(has)) return false;
    }
    if (q) {
      const haystack = taskSearchText(t, topicName.get(t.topicId));
      if (!q.split(/\s+/).every((word) => haystack.includes(word))) return false;
    }
    return true;
  });
}

/** Deadline first (soonest, none last), then priority, then oldest saved. Snoozed tasks are hidden. */
export function upNextOrder(tasks: Task[], now: number): Task[] {
  return tasks
    .filter((t) => !isSnoozed(t, now))
    .sort(
      (a, b) =>
        (a.deadline ?? Infinity) - (b.deadline ?? Infinity) ||
        a.priority - b.priority ||
        a.createdAt - b.createdAt,
    );
}

export type SortKey = 'newest' | 'oldest' | 'priority' | 'deadline' | 'touched' | 'recent';

export const SORT_LABELS: Record<SortKey, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  priority: 'Priority',
  deadline: 'Deadline',
  touched: 'Least recently touched',
  recent: 'Most recently touched',
};

export function sortTasks(tasks: Task[], key: SortKey): Task[] {
  const sorted = [...tasks];
  switch (key) {
    case 'newest':
      return sorted.sort((a, b) => b.createdAt - a.createdAt);
    case 'oldest':
      return sorted.sort((a, b) => a.createdAt - b.createdAt);
    case 'priority':
      return sorted.sort((a, b) => a.priority - b.priority || b.createdAt - a.createdAt);
    case 'deadline':
      return sorted.sort(
        (a, b) => (a.deadline ?? Infinity) - (b.deadline ?? Infinity) || a.priority - b.priority,
      );
    case 'touched':
      return sorted.sort((a, b) => a.lastTouchedAt - b.lastTouchedAt);
    case 'recent':
      return sorted.sort((a, b) => b.lastTouchedAt - a.lastTouchedAt);
  }
}
