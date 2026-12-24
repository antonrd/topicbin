import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useEffect, useState } from 'react';
import { TagChip } from '@/components/tags';
import { Favicon, TopicLabel } from '@/components/ui';
import { db } from '@/lib/db';
import { markOpened } from '@/lib/tasks';
import { openUrl } from '@/lib/tabs';
import type { Topic } from '@/lib/types';
import { hostnameOf } from '@/lib/url';
import { TaskNotes } from './TaskNotes';

interface DrawerState {
  openNotes: (taskId: string) => void;
  /** The task whose notes are open, so page-level keyboard shortcuts can stand down. */
  openTaskId: string | null;
}

const DrawerContext = createContext<DrawerState>({ openNotes: () => {}, openTaskId: null });

export function useNotesDrawer() {
  return useContext(DrawerContext);
}

export function NotesDrawerProvider({
  topics,
  children,
}: {
  topics: Topic[];
  children: React.ReactNode;
}) {
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  return (
    <DrawerContext.Provider value={{ openNotes: setOpenTaskId, openTaskId }}>
      {children}
      {openTaskId && (
        <NotesDrawer taskId={openTaskId} topics={topics} onClose={() => setOpenTaskId(null)} />
      )}
    </DrawerContext.Provider>
  );
}

function NotesDrawer({
  taskId,
  topics,
  onClose,
}: {
  taskId: string;
  topics: Topic[];
  onClose: () => void;
}) {
  const task = useLiveQuery(() => db.tasks.get(taskId).then((t) => t ?? null), [taskId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (task === null) onClose(); // deleted while open
  }, [task, onClose]);

  if (!task) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end"
      role="dialog"
      aria-modal
      aria-label="Notes"
    >
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-lg flex-col overflow-y-auto bg-white shadow-2xl dark:bg-zinc-900">
        <header className="flex items-start gap-3 border-b border-zinc-200 p-5 dark:border-zinc-800">
          <div className="mt-1">
            <Favicon url={task.url} src={task.favIconUrl} size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <a
              href={task.url}
              onClick={(e) => {
                e.preventDefault();
                void openUrl(task.url);
                if (task.status === 'open') void markOpened(task.id);
              }}
              className="font-semibold break-words hover:text-indigo-600 hover:underline dark:hover:text-indigo-400"
            >
              {task.title}
            </a>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-500">
              <span>{hostnameOf(task.url)}</span>
              <TopicLabel topic={topics.find((t) => t.id === task.topicId)} />
              {task.status !== 'open' && (
                <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-medium dark:bg-zinc-800">
                  {task.status === 'done' ? 'Done' : 'Discarded'}
                </span>
              )}
              {task.tags.map((tag) => (
                <TagChip key={tag} tag={tag} />
              ))}
            </div>
          </div>
          <a
            href={`#/task/${task.id}`}
            onClick={onClose}
            className="mt-0.5 shrink-0 text-xs text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Full page ↗
          </a>
          <button
            type="button"
            className="rounded-md p-1 text-xl leading-none text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            onClick={onClose}
            aria-label="Close notes"
          >
            ×
          </button>
        </header>

        <TaskNotes task={task} autoFocus />
      </aside>
    </div>
  );
}
