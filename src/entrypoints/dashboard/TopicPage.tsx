import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { EmptyState, Favicon } from '@/components/ui';
import { db } from '@/lib/db';
import { formatDate } from '@/lib/dates';
import { updateSettings } from '@/lib/settings';
import { updateTopic } from '@/lib/tasks';
import type { Settings, Task, Topic } from '@/lib/types';
import { EMPTY_FILTERS, type Filters } from './filters';
import { DeleteTopicButton } from './DeleteTopic';
import { ColorPicker } from './SettingsView';
import { TaskViews } from './TaskViews';

function goBack() {
  if (window.history.length > 1) window.history.back();
  else window.location.hash = '#/topics';
}

/** One topic as a small research project: its goal, the pages piled into it, and finished ones. */
export function TopicPage({
  id,
  topics,
  openTasks,
  settings,
  now,
}: {
  id: string;
  topics: Topic[];
  openTasks: Task[];
  settings: Settings;
  now: number;
}) {
  const topic = topics.find((t) => t.id === id);
  const closed = useLiveQuery(
    () =>
      db.tasks
        .where('topicId')
        .equals(id)
        .filter((t) => t.status !== 'open')
        .toArray()
        .then((ts) => ts.sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0))),
    [id],
  );
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);

  if (!topic) {
    return (
      <EmptyState title="This topic no longer exists">
        It may have been deleted.{' '}
        <a className="underline" href="#/topics">
          See all topics
        </a>
      </EmptyState>
    );
  }

  const pages = openTasks.filter((t) => t.topicId === id);
  const isDefault = settings.defaultTopicId === id;

  return (
    <div className="mx-auto max-w-6xl">
      <button
        type="button"
        className="mb-4 text-sm text-zinc-500 hover:text-zinc-900 hover:underline dark:hover:text-zinc-100"
        onClick={goBack}
      >
        ← Back
      </button>

      <header className="mb-6 rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-3">
          <ColorPicker value={topic.color} onChange={(color) => void updateTopic(id, { color })} />
          <NameField key={id} topic={topic} />
          <DeleteTopicButton
            topic={topic}
            topics={topics}
            label="Delete topic"
            onDeleted={() => window.location.replace('#/topics')}
          />
        </div>
        <p className="mt-2 text-sm text-zinc-500">
          {pages.length} open page{pages.length === 1 ? '' : 's'}
          {closed && closed.length > 0 && ` · ${closed.length} done or discarded`}
          {topic.createdAt != null && ` · started ${formatDate(topic.createdAt)}`}
          {isDefault && ' · default topic for new saves'}
        </p>
        <label className="mt-4 block space-y-1">
          <span className="label">Goal</span>
          <GoalField key={id} topic={topic} />
        </label>
      </header>

      {pages.length === 0 ? (
        <EmptyState title={closed?.length ? 'No open pages' : 'No pages yet'}>
          <p>
            {closed?.length ? 'Everything saved here is done or discarded. ' : ''}When you find
            something useful for this topic, click the TabBucket icon (or press{' '}
            <span className="kbd">Alt</span>+<span className="kbd">Shift</span>+
            <span className="kbd">S</span>) and pick <strong>{topic.name}</strong>.
          </p>
          {!isDefault && (
            <button
              type="button"
              className="btn btn-sm mt-3"
              onClick={() => void updateSettings({ defaultTopicId: id })}
            >
              Pre-select this topic for new saves
            </button>
          )}
        </EmptyState>
      ) : (
        <>
          {!isDefault && (
            <p className="mb-3 text-right text-xs">
              <button
                type="button"
                className="text-indigo-600 hover:underline dark:text-indigo-400"
                onClick={() => void updateSettings({ defaultTopicId: id })}
              >
                Pre-select this topic for new saves
              </button>
            </p>
          )}
          <TaskViews
            mode="all"
            tasks={pages}
            topics={topics}
            now={now}
            staleAfterDays={settings.staleAfterDays}
            filters={filters}
            onFiltersChange={setFilters}
            hideTopicFilter
          />
        </>
      )}

      {closed && closed.length > 0 && (
        <section className="mt-8">
          <h2 className="label mb-2">Done & discarded ({closed.length})</h2>
          <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            {closed.map((t) => (
              <li key={t.id}>
                <a
                  href={`#/task/${t.id}`}
                  className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                >
                  <Favicon url={t.url} src={t.favIconUrl} />
                  <span
                    className={`min-w-0 flex-1 truncate ${t.status === 'discarded' ? 'text-zinc-500 line-through' : ''}`}
                  >
                    {t.title}
                  </span>
                  {t.notes.length > 0 && (
                    <span className="shrink-0 text-xs text-zinc-500">
                      {t.notes.length} note{t.notes.length === 1 ? '' : 's'}
                    </span>
                  )}
                  <span className="shrink-0 text-xs text-zinc-500">
                    {t.status === 'done' ? 'Done' : 'Discarded'}
                    {t.closedAt ? ` ${formatDate(t.closedAt)}` : ''}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function NameField({ topic }: { topic: Topic }) {
  const [name, setName] = useState(topic.name);
  useEffect(() => {
    setName(topic.name);
  }, [topic.name]);
  return (
    <input
      className="-mx-2 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-xl font-semibold hover:border-zinc-200 focus:border-zinc-300 dark:hover:border-zinc-700 dark:focus:border-zinc-600"
      value={name}
      onChange={(e) => setName(e.target.value)}
      onBlur={() => {
        const next = name.trim();
        if (next && next !== topic.name) void updateTopic(topic.id, { name: next });
        else setName(topic.name);
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      aria-label="Topic name"
    />
  );
}

function GoalField({ topic }: { topic: Topic }) {
  const [value, setValue] = useState(topic.goal ?? '');
  const latest = useRef({ value, topic });
  latest.current = { value, topic };

  const save = () => {
    const { value, topic } = latest.current;
    const next = value.trim() || undefined;
    if (next !== topic.goal) void updateTopic(topic.id, { goal: next });
  };
  // Also save when leaving the page without blurring the field first.
  useEffect(() => save, []);

  return (
    <textarea
      className="input w-full"
      rows={2}
      placeholder="What do you want to find out or achieve? e.g. Pick a standing desk under €500"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      aria-label="Goal"
    />
  );
}
