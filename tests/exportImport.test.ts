import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { exportData, importData, parseImport } from '@/lib/exportImport';
import { listTopics, saveTask } from '@/lib/tasks';

async function seed() {
  const [watch, read] = await listTopics();
  await saveTask({
    url: 'https://example.com/a',
    title: 'A',
    topicId: watch!.id,
    priority: 1,
    intention: 'n',
  });
  await saveTask({
    url: 'https://example.com/b',
    title: 'B',
    topicId: read!.id,
    priority: 3,
    deadline: 123,
  });
}

describe('export / import', () => {
  it('round-trips everything with replace', async () => {
    await seed();
    const exported = await exportData({ staleAfterDays: 10 });
    const json = JSON.stringify(exported);
    const topicsBefore = await db.topics.toArray();
    const tasksBefore = await db.tasks.toArray();

    await db.delete();
    await db.open(); // fresh db with only the seeded default topics
    const parsed = parseImport(json);
    await importData(parsed, 'replace');

    expect(await db.topics.toArray()).toEqual(topicsBefore);
    expect(await db.tasks.toArray()).toEqual(tasksBefore);
    expect(parsed.settings).toEqual({ staleAfterDays: 10 });
  });

  it('merge keeps existing records and adds new ones', async () => {
    await seed();
    const exported = await exportData();
    await db.delete();
    await db.open();
    await saveTask({
      url: 'https://other.com',
      title: 'Other',
      topicId: (await listTopics())[0]!.id,
      priority: 2,
    });

    await importData(parseImport(JSON.stringify(exported)), 'merge');

    expect(await db.tasks.count()).toBe(3);
    expect(await db.topics.count()).toBe(8); // 4 fresh defaults + 4 imported (different ids)
  });

  it('exports as Topicbin and still accepts files from before the rename (TabBucket)', async () => {
    expect((await exportData()).app).toBe('topicbin');
    const legacy = {
      app: 'tabbucket',
      schemaVersion: 3,
      exportedAt: '',
      topics: [{ id: 't1', name: 'One', color: '#000', order: 0 }],
      tasks: [],
    };
    expect(parseImport(JSON.stringify(legacy)).app).toBe('topicbin');
  });

  it('moves orphaned tasks to the first topic', () => {
    const file = {
      app: 'tabbucket',
      schemaVersion: 1,
      exportedAt: '',
      topics: [{ id: 't1', name: 'One', color: '#000', order: 0 }],
      tasks: [{ id: 'x', url: 'https://a.com', status: 'open', topicId: 'gone' }],
    };
    expect(parseImport(JSON.stringify(file)).tasks[0]?.topicId).toBe('t1');
  });

  it.each([
    ['not json', 'not valid JSON'],
    [JSON.stringify({ app: 'other' }), 'not a Topicbin export'],
    [
      JSON.stringify({ app: 'tabbucket', schemaVersion: 99, topics: [], tasks: [] }),
      'newer version',
    ],
    [JSON.stringify({ app: 'tabbucket', schemaVersion: 1 }), 'missing topics or tasks'],
    [JSON.stringify({ app: 'tabbucket', schemaVersion: 1, topics: [], tasks: [] }), 'no topics'],
  ])('rejects invalid files (%#)', (input, message) => {
    expect(() => parseImport(input)).toThrow(message);
  });
});
