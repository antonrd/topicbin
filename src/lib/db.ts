import Dexie, { type EntityTable } from 'dexie';
import { duplicateGroups, mergeTasks, pickPrimary } from './merge';
import type { Task, Topic } from './types';

export const TOPIC_COLORS = [
  '#ef4444',
  '#f59e0b',
  '#10b981',
  '#0ea5e9',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#64748b',
];

/** A palette color for the n-th topic, cycling through the palette. */
export function topicColor(n: number): string {
  return TOPIC_COLORS[n % TOPIC_COLORS.length]!;
}

const DEFAULT_TOPICS: Array<Omit<Topic, 'id'>> = [
  { name: 'Watch', color: '#ef4444', order: 0 },
  { name: 'Read', color: '#0ea5e9', order: 1 },
  { name: 'Learn', color: '#10b981', order: 2 },
  { name: 'Print', color: '#64748b', order: 3 },
];

export class TopicbinDB extends Dexie {
  tasks!: EntityTable<Task, 'id'>;
  topics!: EntityTable<Topic, 'id'>;

  // The database keeps the extension's original name, so installs from before the rename keep
  // their data.
  constructor(name = 'tabbucket') {
    super(name);
    this.version(1).stores({
      tasks: 'id, status, topicId, priority, deadline, lastTouchedAt, normalizedUrl, createdAt',
      topics: 'id, order',
    });
    this.version(2)
      .stores({
        tasks:
          'id, status, topicId, priority, deadline, lastTouchedAt, normalizedUrl, createdAt, *tags',
      })
      .upgrade((tx) =>
        tx
          .table('tasks')
          .toCollection()
          .modify((t: Partial<Task>) => {
            t.tags ??= [];
          }),
      );
    // v3: `note` became `intention`, plus a `notes` journal. No index changes.
    this.version(3)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('tasks')
          .toCollection()
          .modify((t: Partial<Task> & { note?: string }) => {
            if (t.note && !t.intention) t.intention = t.note;
            delete t.note;
            t.notes ??= [];
          }),
      );
    // v4: one task per page. Earlier versions could end up with an archived and an open copy.
    this.version(4)
      .stores({})
      .upgrade(async (tx) => {
        const table = tx.table<Task, string>('tasks');
        for (const group of duplicateGroups(await table.toArray())) {
          const primary = pickPrimary(group);
          const others = group.filter((t) => t.id !== primary.id);
          await table.put(mergeTasks(primary, others));
          await table.bulkDelete(others.map((t) => t.id));
        }
      });
    this.on('populate', (tx) => {
      tx.table('topics').bulkAdd(DEFAULT_TOPICS.map((t) => ({ ...t, id: crypto.randomUUID() })));
    });
  }
}

export const db = new TopicbinDB();
