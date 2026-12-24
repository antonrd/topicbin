import type { Task, TaskStatus } from './types';

// Pure helpers for keeping one task per page. No db imports: db.ts uses these in an upgrade.

const STATUS_RANK: Record<TaskStatus, number> = { open: 0, done: 1, discarded: 2 };

/** The record that survives a merge: an open one if any, else done, else discarded; then the most recently touched. */
export function pickPrimary(tasks: Task[]): Task {
  return [...tasks].sort(
    (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.lastTouchedAt - a.lastTouchedAt,
  )[0]!;
}

/**
 * Folds `others` into `primary`. The primary keeps its title, topic, priority, status and so on;
 * notes and tags are combined, different intentions are kept, the oldest save date wins.
 */
export function mergeTasks(primary: Task, others: Task[]): Task {
  const all = [primary, ...others];
  const intentions = [
    ...new Set(all.map((t) => t.intention?.trim()).filter((i): i is string => !!i)),
  ];
  const notes = new Map(all.flatMap((t) => t.notes ?? []).map((n) => [n.id, n]));
  return {
    ...primary,
    deadline: primary.deadline ?? others.find((t) => t.deadline != null)?.deadline,
    intention: intentions.length ? intentions.join('\n\n') : undefined,
    tags: [...new Set(all.flatMap((t) => t.tags ?? []))],
    notes: [...notes.values()].sort((a, b) => a.createdAt - b.createdAt),
    createdAt: Math.min(...all.map((t) => t.createdAt)),
    lastTouchedAt: Math.max(...all.map((t) => t.lastTouchedAt)),
  };
}

/** Groups of two or more tasks that point to the same page. */
export function duplicateGroups(tasks: Task[]): Task[][] {
  const groups = new Map<string, Task[]>();
  for (const t of tasks) {
    if (!t.normalizedUrl) continue;
    groups.set(t.normalizedUrl, [...(groups.get(t.normalizedUrl) ?? []), t]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}
