import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { browser, type Browser } from 'wxt/browser';
import { TagInput } from '@/components/tags';
import { DeadlinePicker, Favicon, PriorityPicker, TopicDot } from '@/components/ui';
import { db, topicColor } from '@/lib/db';
import {
  isTypingTarget,
  useBadgeSync,
  useNow,
  useSettings,
  useTagCounts,
  useTopics,
} from '@/lib/hooks';
import { isStale } from '@/lib/stale';
import { formatAgo, formatDate } from '@/lib/dates';
import { addNote } from '@/lib/notes';
import { addTopic, findTaskByUrl, saveTask, setStatus } from '@/lib/tasks';
import { captureFavicon } from '@/lib/favicon';
import { closeTabs, openDashboard } from '@/lib/tabs';
import type { Priority, Task } from '@/lib/types';
import { hostnameOf, isSaveableUrl } from '@/lib/url';

export default function App() {
  const settings = useSettings();
  const topics = useTopics();
  const tagCounts = useTagCounts();
  const now = useNow();
  const openTasks = useLiveQuery(() => db.tasks.where('status').equals('open').toArray(), []);
  const staleCount =
    openTasks && settings
      ? openTasks.filter((t) => isStale(t, Date.now(), settings.staleAfterDays)).length
      : undefined;
  useBadgeSync(staleCount);

  const [tab, setTab] = useState<Browser.tabs.Tab>();
  const [existing, setExisting] = useState<Task | null>();
  const [title, setTitle] = useState('');
  const [topicId, setTopicId] = useState<string>();
  const [priority, setPriority] = useState<Priority>();
  const [deadline, setDeadline] = useState<number>();
  const [intention, setIntention] = useState('');
  /** A new journal note, offered when the page was saved before. */
  const [newNote, setNewNote] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [newTopicName, setNewTopicName] = useState<string | null>(null);
  /** The tab's icon as a data: URL, captured while activeTab is granted (see favicon.ts). */
  const [favicon, setFavicon] = useState<string>();
  /** Which stage change is waiting for confirmation. */
  const [confirmStage, setConfirmStage] = useState<'done' | 'discarded' | null>(null);

  const saveable = isSaveableUrl(tab?.url);

  useEffect(() => {
    void (async () => {
      const [active] = await browser.tabs.query({ active: true, currentWindow: true });
      setTab(active);
      setTitle(active?.title ?? '');
      void captureFavicon(active?.favIconUrl, active?.url).then(setFavicon);
      const found = isSaveableUrl(active?.url) ? await findTaskByUrl(active.url) : undefined;
      setExisting(found ?? null);
      if (found) {
        // Keep a title that was edited in the dashboard rather than the tab's current one.
        setTitle(found.title);
        setTopicId(found.topicId);
        setPriority(found.priority);
        setDeadline(found.deadline);
        setIntention(found.intention ?? '');
        setTags(found.tags);
      }
    })();
  }, []);

  // Fill in defaults once settings, topics and the existing-task lookup are all loaded. Functional
  // updates so a value set by the lookup is never overwritten by a stale render.
  useEffect(() => {
    if (!settings || !topics?.length || existing === undefined) return;
    setTopicId((current) =>
      current && topics.some((t) => t.id === current)
        ? current
        : (topics.find((t) => t.id === settings.defaultTopicId)?.id ?? topics[0]!.id),
    );
    setPriority((current) => current ?? settings.defaultPriority);
  }, [settings, topics, existing]);

  /** Saves the form (and the quick note). Returns the saved task. */
  async function persist() {
    if (!tab || !isSaveableUrl(tab.url) || !topicId || !priority) return undefined;
    const { task } = await saveTask({
      url: tab.url,
      title,
      // Usually captured already when the popup opened; otherwise try once more now.
      favIconUrl: favicon ?? (await captureFavicon(tab.favIconUrl, tab.url)),
      topicId,
      priority,
      deadline,
      intention,
      tags,
    });
    if (newNote.trim()) await addNote(task.id, newNote);
    return task;
  }

  async function save(close: boolean) {
    if (!(await persist())) return;
    if (close) await closeTabs([tab!]);
    window.close();
  }

  /** Applies the form, then moves the entry to done/discarded. */
  async function changeStage(status: 'done' | 'discarded', close: boolean) {
    const task = await persist();
    if (!task) return;
    await setStatus([task.id], status);
    if (close) await closeTabs([tab!]);
    window.close();
  }

  async function createTopic() {
    const name = newTopicName?.trim();
    if (!name) return setNewTopicName(null);
    const topic = await addTopic(name, topicColor(topics?.length ?? 0));
    setTopicId(topic.id);
    setNewTopicName(null);
  }

  const closeByDefault = settings?.closeTabAfterSave ?? true;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        setPriority(Number(e.key) as Priority);
      } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && topics?.length) {
        const i = topics.findIndex((t) => t.id === topicId);
        const next = (i + (e.key === 'ArrowRight' ? 1 : topics.length - 1)) % topics.length;
        setTopicId(topics[next]!.id);
      } else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        void save(closeByDefault);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const header = (
    <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
      <span className="text-sm font-semibold">TabBucket</span>
      <button
        type="button"
        className="text-xs text-indigo-600 hover:underline dark:text-indigo-400"
        onClick={() => void openDashboard(staleCount ? '#/triage' : '').then(() => window.close())}
      >
        {openTasks?.length ?? 0} saved
        {staleCount ? ` · ${staleCount} to review` : ''} →
      </button>
    </header>
  );

  return (
    <div className="w-[380px] text-sm">
      {header}
      {tab && !saveable && (
        <p className="px-4 py-4 text-zinc-500 dark:text-zinc-400">
          This page can't be saved. Only web pages and local files can.
        </p>
      )}
      {tab && saveable && (
        <form
          className="space-y-3 px-4 py-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save(closeByDefault);
          }}
        >
          {existing && (
            <div
              className={`flex items-start gap-2 rounded-md px-2.5 py-1.5 text-xs ${
                existing.status === 'open'
                  ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
              }`}
            >
              <p className="flex-1" data-testid="saved-status">
                {existing.status === 'open'
                  ? `In your bucket · saved ${formatAgo(existing.createdAt, now)}`
                  : `You ${existing.status === 'done' ? 'finished' : 'discarded'} this${existing.closedAt ? ` on ${formatDate(existing.closedAt)}` : ''}`}
                {existing.notes.length > 0 &&
                  ` · ${existing.notes.length} note${existing.notes.length === 1 ? '' : 's'}`}
                {existing.status !== 'open' && '. Saving brings it back.'}
              </p>
              <button
                type="button"
                className="shrink-0 font-semibold hover:underline"
                onClick={() =>
                  void openDashboard(`#/task/${existing.id}`).then(() => window.close())
                }
              >
                Open in TabBucket →
              </button>
            </div>
          )}
          <div className="flex items-start gap-2">
            <div className="pt-2">
              <Favicon url={tab.url!} src={favicon} />
            </div>
            <div className="min-w-0 flex-1">
              <input
                className="input w-full font-medium"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label="Title"
              />
              <p className="mt-0.5 truncate text-xs text-zinc-500">{hostnameOf(tab.url!)}</p>
            </div>
          </div>

          <textarea
            className="input w-full resize-none text-sm"
            rows={2}
            placeholder="Why are you saving this? (optional)"
            value={intention}
            onChange={(e) => setIntention(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void save(closeByDefault);
              }
            }}
            aria-label="Why are you saving this?"
          />

          {existing && (
            <textarea
              className="input w-full resize-none text-sm"
              rows={2}
              placeholder={
                confirmStage === 'done'
                  ? 'What did you learn? (optional)'
                  : existing.notes.length
                    ? `Add a thought or learning (${existing.notes.length} so far)`
                    : 'Add a thought or learning'
              }
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void save(closeByDefault);
                }
              }}
              aria-label="Add a note"
            />
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="label">Topic</span>
              <span className="text-[10px] text-zinc-400">
                <span className="kbd">←</span> <span className="kbd">→</span>
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {topics?.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`chip ${t.id === topicId ? 'chip-active' : ''}`}
                  onClick={() => setTopicId(t.id)}
                >
                  <TopicDot color={t.color} />
                  {t.name}
                </button>
              ))}
              {newTopicName === null ? (
                <button
                  type="button"
                  className="chip border-dashed"
                  onClick={() => setNewTopicName('')}
                >
                  + New
                </button>
              ) : (
                <input
                  autoFocus
                  className="input w-28 py-0.5 text-xs"
                  placeholder="Topic name"
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.target.value)}
                  onBlur={() => void createTopic()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void createTopic();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setNewTopicName(null);
                    }
                  }}
                />
              )}
            </div>
            {topics?.find((t) => t.id === topicId)?.goal && (
              <p
                className="line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400"
                data-testid="topic-goal"
              >
                <span className="font-medium">Goal:</span>{' '}
                {topics.find((t) => t.id === topicId)!.goal}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <span className="label">Tags</span>
            <TagInput
              value={tags}
              onChange={setTags}
              suggestions={tagCounts?.map((c) => c.tag) ?? []}
              placeholder="e.g. rust, work, weekend"
              onEnterEmpty={() => void save(closeByDefault)}
            />
          </div>

          <div className="space-y-1.5">
            <span className="label">Priority</span>
            {priority && <PriorityPicker value={priority} onChange={setPriority} showKeys />}
          </div>

          <div className="space-y-1.5">
            <span className="label">Deadline</span>
            <DeadlinePicker value={deadline} onChange={setDeadline} now={now} />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              autoFocus
              className={`btn flex-1 ${closeByDefault ? 'btn-primary' : ''}`}
              onClick={() => void save(true)}
            >
              Save & close{' '}
              {closeByDefault && (
                <span className="kbd border-indigo-400 bg-indigo-500 text-white">↵</span>
              )}
            </button>
            <button
              type="button"
              className={`btn ${closeByDefault ? '' : 'btn-primary flex-1'}`}
              onClick={() => void save(false)}
            >
              Save only {!closeByDefault && <span className="kbd">↵</span>}
            </button>
          </div>

          {existing &&
            (confirmStage ? (
              <div
                className="space-y-2 rounded-md border border-zinc-300 p-2.5 dark:border-zinc-700"
                role="group"
                aria-label="Confirm stage change"
              >
                <p className="text-xs">
                  <span className="font-semibold">
                    {confirmStage === 'done' ? 'Mark this as done?' : 'Discard this entry?'}
                  </span>{' '}
                  <span className="text-zinc-500 dark:text-zinc-400">
                    It moves to the Archive
                    {newNote.trim()
                      ? ' with your note'
                      : confirmStage === 'done'
                        ? '. You can add what you learned in the note box above'
                        : ''}
                    . Your edits above are saved too.
                  </span>
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    autoFocus
                    className={`btn btn-sm flex-1 ${
                      confirmStage === 'done'
                        ? 'btn-primary'
                        : 'border-red-600 bg-red-600 text-white hover:bg-red-700 dark:border-red-600 dark:bg-red-600'
                    }`}
                    onClick={() => void changeStage(confirmStage, true)}
                  >
                    {confirmStage === 'done' ? 'Done' : 'Discard'} & close tab
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void changeStage(confirmStage, false)}
                  >
                    Keep tab open
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setConfirmStage(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <span className="label mr-auto">Stage</span>
                {existing.status !== 'done' && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setConfirmStage('done')}
                  >
                    ✓ Mark done{existing.status === 'discarded' && ' instead'}
                  </button>
                )}
                {existing.status !== 'discarded' && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => setConfirmStage('discarded')}
                  >
                    ✕ Discard{existing.status === 'done' && ' instead'}
                  </button>
                )}
              </div>
            ))}
        </form>
      )}
    </div>
  );
}
