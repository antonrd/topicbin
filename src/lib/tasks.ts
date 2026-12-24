import { db } from './db';
import { DAY } from './dates';
import { duplicateGroups, mergeTasks, pickPrimary } from './merge';
import { mergeTags, normalizeTags } from './tags';
import type { Priority, Task, TaskStatus, Topic } from './types';
import { detectKind, normalizeUrl } from './url';

export interface SaveInput {
  url: string;
  title: string;
  favIconUrl?: string;
  topicId: string;
  priority: Priority;
  deadline?: number;
  intention?: string;
  /** Omitted: an existing task keeps its tags. Given: replaces them, or adds to them with `tagMode: 'merge'`. */
  tags?: string[];
  tagMode?: 'replace' | 'merge';
}

export interface SaveResult {
  task: Task;
  /** True when a task for this page already existed (open or archived) and was updated instead. */
  existed: boolean;
  /** True when that task was archived and saving brought it back. */
  reopened: boolean;
}

/** The task for this page in any status (there is at most one, see `merge.ts`). */
export async function findTaskByUrl(url: string): Promise<Task | undefined> {
  const matches = await db.tasks.where('normalizedUrl').equals(normalizeUrl(url)).toArray();
  return matches.length ? pickPrimary(matches) : undefined;
}

export async function saveTask(input: SaveInput, now = Date.now()): Promise<SaveResult> {
  const normalizedUrl = normalizeUrl(input.url);
  const title = input.title.trim() || input.url;
  const intention = input.intention?.trim() || undefined;
  const tags = input.tags && normalizeTags(input.tags);

  return db.transaction('rw', db.tasks, async () => {
    // One task per page: if this page was saved before (even if archived), update and reopen it.
    const matches = await db.tasks.where('normalizedUrl').equals(normalizedUrl).toArray();
    if (matches.length) {
      const primary = pickPrimary(matches);
      const rest = matches.filter((t) => t.id !== primary.id);
      const existing = mergeTasks(primary, rest);
      if (rest.length) await db.tasks.bulkDelete(rest.map((t) => t.id));
      const updated: Task = {
        ...existing,
        url: input.url,
        title,
        favIconUrl: input.favIconUrl ?? existing.favIconUrl,
        topicId: input.topicId,
        priority: input.priority,
        deadline: input.deadline ?? existing.deadline,
        intention: intention ?? existing.intention,
        tags: !tags
          ? existing.tags
          : input.tagMode === 'merge'
            ? mergeTags(existing.tags, tags)
            : tags,
        status: 'open',
        closedAt: undefined,
        lastTouchedAt: now,
        snoozedUntil: undefined,
      };
      await db.tasks.put(updated);
      return { task: updated, existed: true, reopened: existing.status !== 'open' };
    }

    const task: Task = {
      id: crypto.randomUUID(),
      url: input.url,
      normalizedUrl,
      title,
      favIconUrl: input.favIconUrl,
      kind: detectKind(input.url),
      topicId: input.topicId,
      priority: input.priority,
      tags: tags ?? [],
      deadline: input.deadline,
      intention,
      notes: [],
      status: 'open',
      createdAt: now,
      lastTouchedAt: now,
    };
    await db.tasks.add(task);
    return { task, existed: false, reopened: false };
  });
}

export type TaskPatch = Partial<
  Pick<Task, 'title' | 'topicId' | 'priority' | 'deadline' | 'intention' | 'kind' | 'tags'>
>;

/** Editing a task counts as touching it. `undefined` values clear the field. */
export async function updateTasks(ids: string[], patch: TaskPatch, now = Date.now()) {
  await db.transaction('rw', db.tasks, async () => {
    const tasks = await db.tasks.bulkGet(ids);
    await db.tasks.bulkPut(
      tasks
        .filter((t): t is Task => !!t)
        .map((t) => ({
          ...t,
          ...patch,
          ...(patch.tags && { tags: normalizeTags(patch.tags) }),
          lastTouchedAt: now,
        })),
    );
  });
}

/**
 * Restoring (`open`) a task whose page is already open again merges it into that open task, which
 * keeps its topic/priority/deadline and gains the restored task's notes and tags.
 */
export async function setStatus(
  ids: string[],
  status: TaskStatus,
  now = Date.now(),
): Promise<{ merged: number }> {
  return db.transaction('rw', db.tasks, async () => {
    const tasks = (await db.tasks.bulkGet(ids)).filter((t): t is Task => !!t);
    let merged = 0;
    for (const t of tasks) {
      if (status !== 'open') {
        await db.tasks.put({ ...t, status, closedAt: now });
        continue;
      }
      const twin = await db.tasks
        .where('normalizedUrl')
        .equals(t.normalizedUrl)
        .filter((x) => x.id !== t.id && x.status === 'open')
        .first();
      if (twin) {
        await db.tasks.put({ ...mergeTasks(twin, [t]), lastTouchedAt: now });
        await db.tasks.delete(t.id);
        merged++;
      } else {
        await db.tasks.put({
          ...t,
          status,
          closedAt: undefined,
          snoozedUntil: undefined,
          lastTouchedAt: now,
        });
      }
    }
    return { merged };
  });
}

/** Merges every group of tasks that point to the same page. Returns how many records were folded in. */
export async function consolidateDuplicates(): Promise<number> {
  return db.transaction('rw', db.tasks, async () => {
    let folded = 0;
    for (const group of duplicateGroups(await db.tasks.toArray())) {
      const primary = pickPrimary(group);
      const others = group.filter((t) => t.id !== primary.id);
      await db.tasks.put(mergeTasks(primary, others));
      await db.tasks.bulkDelete(others.map((t) => t.id));
      folded += others.length;
    }
    return folded;
  });
}

/** "Still relevant": resets the staleness clock and clears any snooze. */
export async function keepTask(id: string, now = Date.now()) {
  await db.tasks.update(id, { lastTouchedAt: now, snoozedUntil: undefined });
}

export async function snoozeTask(id: string, days: number, now = Date.now()) {
  await db.tasks.update(id, { snoozedUntil: now + days * DAY });
}

export async function markOpened(id: string, now = Date.now()) {
  await keepTask(id, now);
}

export async function deleteTasks(ids: string[]) {
  await db.tasks.bulkDelete(ids);
}

/** Restores a task exactly as it was (used for undo). */
export async function restoreTask(task: Task) {
  await db.tasks.put(task);
}

// --- Topics ---

export async function listTopics(): Promise<Topic[]> {
  return db.topics.orderBy('order').toArray();
}

export async function addTopic(
  name: string,
  color: string,
  goal?: string,
  now = Date.now(),
): Promise<Topic> {
  const last = await db.topics.orderBy('order').last();
  const topic: Topic = {
    id: crypto.randomUUID(),
    name: name.trim(),
    color,
    order: (last?.order ?? -1) + 1,
    goal: goal?.trim() || undefined,
    createdAt: now,
  };
  await db.topics.add(topic);
  return topic;
}

export async function updateTopic(
  id: string,
  patch: Partial<Pick<Topic, 'name' | 'color' | 'goal'>>,
) {
  await db.topics.update(id, patch);
}

export async function reorderTopics(orderedIds: string[]) {
  await db.transaction('rw', db.topics, async () => {
    await Promise.all(orderedIds.map((id, order) => db.topics.update(id, { order })));
  });
}

/** What `deleteTopic` removed or changed, so it can be undone with `restoreTopic`. */
export interface DeletedTopic {
  topic: Topic;
  tasks: Task[];
}

/**
 * Deletes a topic. Its tasks (in any status) move to `reassignTo`, or are deleted with it when
 * `reassignTo` is null.
 */
export async function deleteTopic(id: string, reassignTo: string | null): Promise<DeletedTopic> {
  if (id === reassignTo) throw new Error('Cannot reassign tasks to the topic being deleted');
  return db.transaction('rw', db.tasks, db.topics, async () => {
    const topic = await db.topics.get(id);
    if (!topic) throw new Error('Topic not found');
    const tasks = await db.tasks.where('topicId').equals(id).toArray();
    if (reassignTo === null) {
      await db.tasks.bulkDelete(tasks.map((t) => t.id));
    } else {
      if (!(await db.topics.get(reassignTo))) throw new Error('Target topic not found');
      await db.tasks.where('topicId').equals(id).modify({ topicId: reassignTo });
    }
    await db.topics.delete(id);
    return { topic, tasks };
  });
}

/** Undoes `deleteTopic`: brings back the topic and its tasks as they were. */
export async function restoreTopic({ topic, tasks }: DeletedTopic) {
  await db.transaction('rw', db.tasks, db.topics, async () => {
    await db.topics.put(topic);
    await db.tasks.bulkPut(tasks);
  });
  // A page may have been saved again in the meantime; keep one entry per page.
  await consolidateDuplicates();
}

/** The configured default topic, falling back to the first one if it was deleted. */
export async function resolveDefaultTopic(defaultTopicId?: string): Promise<Topic | undefined> {
  if (defaultTopicId) {
    const topic = await db.topics.get(defaultTopicId);
    if (topic) return topic;
  }
  return db.topics.orderBy('order').first();
}

/** Everything free-text search should look at: title, URL, intention, notes, tags and topic name. */
export function taskSearchText(task: Task, topicName = ''): string {
  return [
    task.title,
    task.url,
    task.intention ?? '',
    ...task.notes.map((n) => n.text),
    topicName,
    ...task.tags.map((t) => `#${t}`),
  ]
    .join(' ')
    .toLowerCase();
}
