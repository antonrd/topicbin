import { db } from './db';
import { normalizeTags } from './tags';
import { consolidateDuplicates } from './tasks';
import type { Note, Settings, Task, Topic } from './types';

/** v2 added `Task.tags`; v3 renamed `note` to `intention` and added `notes`. Older files are still accepted. */
export const EXPORT_SCHEMA_VERSION = 3;

const APP_ID = 'topicbin';
/** Files exported before the extension was renamed from TabBucket. */
const LEGACY_APP_IDS = ['tabbucket'];

export interface ExportFile {
  app: typeof APP_ID;
  schemaVersion: number;
  exportedAt: string;
  topics: Topic[];
  tasks: Task[];
  settings?: Partial<Settings>;
}

export async function exportData(settings?: Partial<Settings>): Promise<ExportFile> {
  const [topics, tasks] = await Promise.all([db.topics.toArray(), db.tasks.toArray()]);
  return {
    app: APP_ID,
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    topics,
    tasks,
    settings,
  };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function isNote(v: unknown): v is Note {
  return (
    isObject(v) &&
    typeof v.id === 'string' &&
    typeof v.text === 'string' &&
    typeof v.createdAt === 'number'
  );
}

/** Parses and validates an export file. Throws an Error with a readable message if invalid. */
export function parseImport(json: string): ExportFile {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('The file is not valid JSON.');
  }
  if (
    !isObject(data) ||
    typeof data.app !== 'string' ||
    (data.app !== APP_ID && !LEGACY_APP_IDS.includes(data.app))
  ) {
    throw new Error('This is not a Topicbin export file.');
  }
  if (typeof data.schemaVersion !== 'number' || data.schemaVersion > EXPORT_SCHEMA_VERSION) {
    throw new Error('This export was made by a newer version of Topicbin.');
  }
  if (!Array.isArray(data.topics) || !Array.isArray(data.tasks)) {
    throw new Error('The export file is missing topics or tasks.');
  }
  const topics = data.topics.filter(
    (t): t is Topic => isObject(t) && typeof t.id === 'string' && typeof t.name === 'string',
  );
  if (topics.length === 0) throw new Error('The export file contains no topics.');

  const topicIds = new Set(topics.map((t) => t.id));
  const tasks = data.tasks
    .filter(
      (t): t is Task =>
        isObject(t) &&
        typeof t.id === 'string' &&
        typeof t.url === 'string' &&
        typeof t.status === 'string',
    )
    .map(({ note, ...t }: Task & { note?: unknown }) => ({
      ...t,
      intention:
        typeof t.intention === 'string' ? t.intention : typeof note === 'string' ? note : undefined,
      notes: Array.isArray(t.notes) ? t.notes.filter(isNote) : [],
      // Orphaned tasks go to the first topic rather than being lost.
      topicId: topicIds.has(t.topicId) ? t.topicId : topics[0]!.id,
      tags: Array.isArray(t.tags) ? normalizeTags(t.tags.filter((x) => typeof x === 'string')) : [],
    }));

  return {
    app: APP_ID,
    schemaVersion: data.schemaVersion,
    exportedAt: String(data.exportedAt ?? ''),
    topics,
    tasks,
    settings: isObject(data.settings) ? (data.settings as Partial<Settings>) : undefined,
  };
}

/**
 * `merge` adds the file's topics and tasks, overwriting records with the same id.
 * `replace` wipes everything first.
 */
export async function importData(file: ExportFile, mode: 'merge' | 'replace') {
  await db.transaction('rw', db.tasks, db.topics, async () => {
    if (mode === 'replace') {
      await db.tasks.clear();
      await db.topics.clear();
    }
    await db.topics.bulkPut(file.topics);
    await db.tasks.bulkPut(file.tasks);
  });
  // Merging can bring in a second copy of a page you already have.
  const merged = await consolidateDuplicates();
  return { topics: file.topics.length, tasks: file.tasks.length, merged };
}
