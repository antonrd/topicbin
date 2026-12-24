import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import { DAY } from '@/lib/dates';
import {
  addTopic,
  updateTopic,
  deleteTopic,
  keepTask,
  listTopics,
  resolveDefaultTopic,
  restoreTopic,
  saveTask,
  setStatus,
  snoozeTask,
  updateTasks,
} from '@/lib/tasks';

async function firstTopicId() {
  return (await listTopics())[0]!.id;
}

describe('topics', () => {
  it('seeds default topics in order', async () => {
    expect((await listTopics()).map((t) => t.name)).toEqual(['Watch', 'Read', 'Learn', 'Print']);
  });

  it('adds topics at the end', async () => {
    await addTopic('  Someday ', '#000');
    const topics = await listTopics();
    expect(topics.at(-1)).toMatchObject({ name: 'Someday', order: 4 });
  });

  it('moves tasks of a deleted topic to the chosen one', async () => {
    const [watch, read] = await listTopics();
    await saveTask({ url: 'https://a.com/1', title: 'A', topicId: watch!.id, priority: 1 });
    const { task: done } = await saveTask({
      url: 'https://a.com/2',
      title: 'B',
      topicId: watch!.id,
      priority: 1,
    });
    await setStatus([done.id], 'done');

    await deleteTopic(watch!.id, read!.id);

    expect(await db.topics.get(watch!.id)).toBeUndefined();
    const tasks = await db.tasks.toArray();
    expect(tasks.every((t) => t.topicId === read!.id)).toBe(true);
  });

  it('deletes a topic together with its tasks, and leaves other topics alone', async () => {
    const [watch, read] = await listTopics();
    const { task: a } = await saveTask({
      url: 'https://a.com/1',
      title: 'A',
      topicId: watch!.id,
      priority: 1,
    });
    await setStatus([a.id], 'done');
    await saveTask({ url: 'https://a.com/2', title: 'B', topicId: watch!.id, priority: 1 });
    const { task: other } = await saveTask({
      url: 'https://b.com/1',
      title: 'C',
      topicId: read!.id,
      priority: 1,
    });

    const deleted = await deleteTopic(watch!.id, null);

    expect(deleted.tasks).toHaveLength(2);
    expect(await db.topics.get(watch!.id)).toBeUndefined();
    expect((await db.tasks.toArray()).map((t) => t.id)).toEqual([other.id]);
  });

  it('undoes a topic deletion in either mode', async () => {
    const [watch, read] = await listTopics();
    await saveTask({ url: 'https://a.com/1', title: 'A', topicId: watch!.id, priority: 1 });

    await restoreTopic(await deleteTopic(watch!.id, null));
    expect(await db.topics.get(watch!.id)).toMatchObject({ name: 'Watch' });
    expect((await db.tasks.toArray())[0]).toMatchObject({ topicId: watch!.id, title: 'A' });

    await restoreTopic(await deleteTopic(watch!.id, read!.id));
    expect((await db.tasks.toArray())[0]).toMatchObject({ topicId: watch!.id });
  });

  it('merges a restored task with a page saved again in the meantime', async () => {
    const [watch, read] = await listTopics();
    await saveTask({ url: 'https://a.com/1', title: 'A', topicId: watch!.id, priority: 1 });
    const deleted = await deleteTopic(watch!.id, null);
    await saveTask({ url: 'https://a.com/1', title: 'A again', topicId: read!.id, priority: 2 });

    await restoreTopic(deleted);

    expect(await db.tasks.count()).toBe(1);
  });

  it('falls back to the first topic when the default was deleted', async () => {
    const topics = await listTopics();
    expect((await resolveDefaultTopic('missing'))?.id).toBe(topics[0]!.id);
    expect((await resolveDefaultTopic(topics[2]!.id))?.id).toBe(topics[2]!.id);
  });
});

describe('saveTask', () => {
  it('creates an open task with detected kind', async () => {
    const topicId = await firstTopicId();
    const { task, existed } = await saveTask(
      { url: 'https://youtu.be/abc', title: ' Talk ', topicId, priority: 1, intention: '  ' },
      1000,
    );
    expect(existed).toBe(false);
    expect(task).toMatchObject({
      title: 'Talk',
      kind: 'video',
      status: 'open',
      createdAt: 1000,
      lastTouchedAt: 1000,
      normalizedUrl: 'youtube.com/watch?v=abc',
    });
    expect(task.intention).toBeUndefined();
    expect(task.notes).toEqual([]);
  });

  it('updates the existing open task for the same page instead of duplicating', async () => {
    const [watch, read] = await listTopics();
    const first = await saveTask(
      {
        url: 'https://example.com/post?utm_source=x',
        title: 'Post',
        topicId: watch!.id,
        priority: 3,
        intention: 'keep me',
        deadline: 5,
      },
      1000,
    );
    await snoozeTask(first.task.id, 7, 1000);

    const second = await saveTask(
      { url: 'https://www.example.com/post/', title: 'Post v2', topicId: read!.id, priority: 1 },
      2000,
    );

    expect(second.existed).toBe(true);
    expect(await db.tasks.count()).toBe(1);
    expect(second.task).toMatchObject({
      id: first.task.id,
      title: 'Post v2',
      topicId: read!.id,
      priority: 1,
      intention: 'keep me',
      deadline: 5,
      createdAt: 1000,
      lastTouchedAt: 2000,
    });
    expect((await db.tasks.get(first.task.id))?.snoozedUntil).toBeUndefined();
  });

  it('reopens the archived task for the same page instead of creating a second one', async () => {
    const topicId = await firstTopicId();
    const first = await saveTask({
      url: 'https://example.com/a',
      title: 'A',
      topicId,
      priority: 2,
    });
    await setStatus([first.task.id], 'done');
    const second = await saveTask({
      url: 'https://example.com/a?utm_source=x',
      title: 'A',
      topicId,
      priority: 1,
    });
    expect(second).toMatchObject({ existed: true, reopened: true });
    expect(await db.tasks.count()).toBe(1);
    const saved = await db.tasks.get(first.task.id);
    expect(saved).toMatchObject({ status: 'open', priority: 1 });
    expect(saved?.closedAt).toBeUndefined();
  });
});

describe('status and touch helpers', () => {
  it('records closedAt and clears it on restore', async () => {
    const topicId = await firstTopicId();
    const { task } = await saveTask(
      { url: 'https://example.com/a', title: 'A', topicId, priority: 2 },
      0,
    );
    await setStatus([task.id], 'discarded', 500);
    expect(await db.tasks.get(task.id)).toMatchObject({ status: 'discarded', closedAt: 500 });
    await setStatus([task.id], 'open', 900);
    const restored = await db.tasks.get(task.id);
    expect(restored).toMatchObject({ status: 'open', lastTouchedAt: 900 });
    expect(restored?.closedAt).toBeUndefined();
  });

  it('keep resets the clock and clears a snooze', async () => {
    const topicId = await firstTopicId();
    const { task } = await saveTask(
      { url: 'https://example.com/a', title: 'A', topicId, priority: 2 },
      0,
    );
    await snoozeTask(task.id, 7, 0);
    expect((await db.tasks.get(task.id))?.snoozedUntil).toBe(7 * DAY);
    await keepTask(task.id, 100 * DAY);
    const kept = await db.tasks.get(task.id);
    expect(kept?.lastTouchedAt).toBe(100 * DAY);
    expect(kept?.snoozedUntil).toBeUndefined();
  });

  it('updateTasks edits several tasks and touches them', async () => {
    const [watch, read] = await listTopics();
    const a = await saveTask(
      { url: 'https://example.com/a', title: 'A', topicId: watch!.id, priority: 2, deadline: 9 },
      0,
    );
    const b = await saveTask(
      { url: 'https://example.com/b', title: 'B', topicId: watch!.id, priority: 2 },
      0,
    );
    await updateTasks([a.task.id, b.task.id], { topicId: read!.id, deadline: undefined }, 50);
    for (const t of await db.tasks.toArray()) {
      expect(t).toMatchObject({ topicId: read!.id, lastTouchedAt: 50 });
      expect(t.deadline).toBeUndefined();
    }
  });
});

describe('topics as projects', () => {
  it('creates an empty topic with a goal and a start date', async () => {
    const topic = await addTopic('Standing desk', '#000', '  Pick one under €500 ', 1234);
    expect(await db.topics.get(topic.id)).toMatchObject({
      name: 'Standing desk',
      goal: 'Pick one under €500',
      createdAt: 1234,
    });
    expect(await db.tasks.where('topicId').equals(topic.id).count()).toBe(0);
  });

  it('a blank goal is stored as no goal, and goals can be edited', async () => {
    const topic = await addTopic('Rust', '#000', '   ');
    expect((await db.topics.get(topic.id))?.goal).toBeUndefined();
    await updateTopic(topic.id, { goal: 'Ship a CLI' });
    expect((await db.topics.get(topic.id))?.goal).toBe('Ship a CLI');
  });

  it('goals survive a backup export and import', async () => {
    const { exportData, importData, parseImport } = await import('@/lib/exportImport');
    const topic = await addTopic('Japan trip', '#000', 'Plan two weeks in spring');
    const file = JSON.stringify(await exportData());
    await db.delete();
    await db.open();
    await importData(parseImport(file), 'replace');
    expect((await db.topics.get(topic.id))?.goal).toBe('Plan two weeks in spring');
  });
});
