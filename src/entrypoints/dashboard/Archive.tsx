import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { EmptyState, Favicon, TopicLabel } from '@/components/ui';
import { db } from '@/lib/db';
import { formatDate } from '@/lib/dates';
import { deleteTasks, setStatus, taskSearchText } from '@/lib/tasks';
import { openUrl } from '@/lib/tabs';
import type { Topic } from '@/lib/types';
import { hostnameOf } from '@/lib/url';
import { useConfirm } from './confirm';
import { useNotesDrawer } from './NotesDrawer';
import { useToast } from './toast';

export function Archive({ topics }: { topics: Topic[] }) {
  const toast = useToast();
  const { openNotes } = useNotesDrawer();
  const confirm = useConfirm();
  const [status, setStatusFilter] = useState<'all' | 'done' | 'discarded'>('all');
  const [search, setSearch] = useState('');
  const [confirmPurge, setConfirmPurge] = useState(false);

  const closed = useLiveQuery(
    () =>
      db.tasks
        .where('status')
        .anyOf(status === 'all' ? ['done', 'discarded'] : [status])
        .toArray()
        .then((ts) => ts.sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0))),
    [status],
  );
  if (!closed) return null;

  const q = search.trim().toLowerCase();
  const visible = q ? closed.filter((t) => taskSearchText(t).includes(q)) : closed;
  const discarded = closed.filter((t) => t.status === 'discarded');

  async function purgeDiscarded() {
    const all = await db.tasks.where('status').equals('discarded').primaryKeys();
    await deleteTasks(all);
    setConfirmPurge(false);
    toast(`Deleted ${all.length} discarded task${all.length === 1 ? '' : 's'}`);
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          type="search"
          className="input w-full sm:w-64"
          placeholder="Search archive…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="input"
          value={status}
          onChange={(e) => setStatusFilter(e.target.value as typeof status)}
        >
          <option value="all">Done & discarded</option>
          <option value="done">Done</option>
          <option value="discarded">Discarded</option>
        </select>
        <div className="ml-auto">
          {confirmPurge ? (
            <span className="flex items-center gap-2 text-sm">
              Permanently delete all discarded tasks?
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => void purgeDiscarded()}
              >
                Delete
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setConfirmPurge(false)}>
                Cancel
              </button>
            </span>
          ) : (
            status !== 'done' &&
            discarded.length > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => setConfirmPurge(true)}
              >
                Delete all discarded
              </button>
            )
          )}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState title="The archive is empty">
          Tasks you mark as done or discard end up here.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
          {visible.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-3 py-2.5">
              <Favicon url={t.url} src={t.favIconUrl} />
              <div className="min-w-0 flex-1">
                <a
                  href={t.url}
                  onClick={(e) => {
                    e.preventDefault();
                    void openUrl(t.url);
                  }}
                  className={`line-clamp-1 font-medium hover:underline ${t.status === 'discarded' ? 'text-zinc-500 line-through' : ''}`}
                >
                  {t.title}
                </a>
                <p className="mt-0.5 flex flex-wrap gap-x-2.5 text-xs text-zinc-500">
                  <span>{hostnameOf(t.url)}</span>
                  <TopicLabel topic={topics.find((x) => x.id === t.topicId)} />
                  {t.tags.length > 0 && <span>{t.tags.map((x) => `#${x}`).join(' ')}</span>}
                  <span>
                    {t.status === 'done' ? 'Done' : 'Discarded'}{' '}
                    {t.closedAt ? formatDate(t.closedAt) : ''}
                  </span>
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => openNotes(t.id)}
              >
                {t.notes.length ? `Notes (${t.notes.length})` : 'Add notes'}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={async () => {
                  const { merged } = await setStatus([t.id], 'open');
                  toast(
                    merged
                      ? 'Merged into the open entry for the same page'
                      : 'Restored to your bucket',
                  );
                }}
              >
                Restore
              </button>
              <button
                type="button"
                className="btn btn-sm btn-ghost text-red-600 dark:text-red-400"
                onClick={async () => {
                  const ok = await confirm({
                    title: 'Delete permanently?',
                    message: (
                      <>
                        <strong className="font-medium text-zinc-900 dark:text-zinc-100">
                          {t.title}
                        </strong>
                        {t.notes.length > 0 &&
                          ` and its ${t.notes.length} note${t.notes.length === 1 ? '' : 's'}`}{' '}
                        will be removed for good.
                      </>
                    ),
                    confirmLabel: 'Delete',
                    danger: true,
                  });
                  if (!ok) return;
                  await deleteTasks([t.id]);
                  toast('Deleted permanently', () => db.tasks.put(t).then(() => {}));
                }}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
