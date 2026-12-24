import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { db } from '@/lib/db';
import { useBadgeSync, useHashRoute, useNow, useSettings, useTopics } from '@/lib/hooks';
import { isStale } from '@/lib/stale';
import { Archive } from './Archive';
import { EMPTY_FILTERS, type Filters } from './filters';
import { SettingsView } from './SettingsView';
import { TaskPage } from './TaskPage';
import { TopicPage } from './TopicPage';
import { TaskViews, type ListMode } from './TaskViews';
import { ConfirmProvider } from './confirm';
import { NotesDrawerProvider } from './NotesDrawer';
import { ToastProvider } from './toast';
import { Triage } from './Triage';

const NAV = [
  { route: '/next', label: 'Up next' },
  { route: '/topics', label: 'Topics' },
  { route: '/all', label: 'All' },
  { route: '/triage', label: 'Review' },
  { route: '/archive', label: 'Archive' },
  { route: '/settings', label: 'Settings' },
];

export default function App() {
  const route = useHashRoute('/next');
  const now = useNow();
  const settings = useSettings();
  const topics = useTopics();
  const openTasks = useLiveQuery(() => db.tasks.where('status').equals('open').toArray(), []);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);

  // Uses the exact time (not the once-a-minute `now`) so tasks touched a moment ago are counted correctly;
  // `now` stays a dependency so the count refreshes as tasks age.
  const staleCount = useMemo(
    () =>
      openTasks && settings
        ? openTasks.filter((t) => isStale(t, Date.now(), settings.staleAfterDays)).length
        : undefined,
    [openTasks, settings, now],
  );
  useBadgeSync(staleCount);

  const ready = settings && topics && openTasks;

  return (
    <ToastProvider>
      <ConfirmProvider>
        <NotesDrawerProvider topics={topics ?? []}>
          <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
            <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
                <h1 className="flex items-center gap-2 font-semibold">
                  <img src="/icon/32.png" alt="" className="size-5" />
                  TabBucket
                  {openTasks && (
                    <span className="text-sm font-normal text-zinc-500">
                      {openTasks.length} open
                    </span>
                  )}
                </h1>
                <nav className="-mx-1 flex flex-wrap gap-1">
                  {NAV.map((item) => (
                    <a
                      key={item.route}
                      href={`#${item.route}`}
                      className={`rounded-md px-2.5 py-1.5 text-sm font-medium ${
                        route === item.route ||
                        (item.route === '/topics' && route.startsWith('/topic/'))
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {item.label}
                      {item.route === '/triage' && !!staleCount && (
                        <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 text-xs text-white">
                          {staleCount}
                        </span>
                      )}
                    </a>
                  ))}
                </nav>
              </div>
            </header>

            <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
              {ready &&
                (route.startsWith('/topic/') ? (
                  <TopicPage
                    key={route}
                    id={decodeURIComponent(route.slice('/topic/'.length))}
                    topics={topics}
                    openTasks={openTasks}
                    settings={settings}
                    now={now}
                  />
                ) : route.startsWith('/task/') ? (
                  <TaskPage
                    key={route}
                    id={decodeURIComponent(route.slice('/task/'.length))}
                    topics={topics}
                    now={now}
                    staleAfterDays={settings.staleAfterDays}
                  />
                ) : route === '/triage' ? (
                  <Triage
                    tasks={openTasks}
                    topics={topics}
                    now={now}
                    staleAfterDays={settings.staleAfterDays}
                  />
                ) : route === '/archive' ? (
                  <Archive topics={topics} />
                ) : route === '/settings' ? (
                  <SettingsView settings={settings} topics={topics} />
                ) : (
                  <TaskViews
                    key={route}
                    mode={
                      (['next', 'topics', 'all'].includes(route.slice(1))
                        ? route.slice(1)
                        : 'next') as ListMode
                    }
                    tasks={openTasks}
                    topics={topics}
                    now={now}
                    staleAfterDays={settings.staleAfterDays}
                    filters={filters}
                    onFiltersChange={setFilters}
                  />
                ))}
            </main>
          </div>
        </NotesDrawerProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
