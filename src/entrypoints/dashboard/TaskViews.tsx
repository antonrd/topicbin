import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/ui';
import { useTagCounts } from '@/lib/hooks';
import type { Task, Topic } from '@/lib/types';
import { BulkBar } from './BulkBar';
import { FilterBar } from './FilterBar';
import { NewTopic } from './NewTopic';
import {
  applyFilters,
  isFiltering,
  SORT_LABELS,
  sortTasks,
  upNextOrder,
  type Filters,
  type SortKey,
} from './filters';
import { TaskRow } from './TaskRow';
import { TopicsBoard } from './TopicsBoard';

export type ListMode = 'next' | 'topics' | 'all';

interface Props {
  mode: ListMode;
  tasks: Task[];
  topics: Topic[];
  now: number;
  staleAfterDays: number | null;
  filters: Filters;
  onFiltersChange: (f: Filters) => void;
  /** For lists that are already limited to one topic (the topic page). */
  hideTopicFilter?: boolean;
}

export function TaskViews({
  mode,
  tasks,
  topics,
  now,
  staleAfterDays,
  filters,
  onFiltersChange,
  hideTopicFilter = false,
}: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<SortKey>('newest');
  const tagCounts = useTagCounts();
  const allTags = useMemo(() => tagCounts?.map((c) => c.tag) ?? [], [tagCounts]);
  const openTags = useMemo(
    () => tagCounts?.filter((c) => c.open > 0).map((c) => c.tag) ?? [],
    [tagCounts],
  );

  const filtered = useMemo(
    () => applyFilters(tasks, filters, topics, now, staleAfterDays),
    [tasks, filters, topics, now, staleAfterDays],
  );
  const visible = useMemo(
    () =>
      mode === 'next'
        ? upNextOrder(filtered, now)
        : mode === 'all'
          ? sortTasks(filtered, sort)
          : filtered,
    [mode, filtered, now, sort],
  );
  // Drop selections that are no longer visible (e.g. after a filter change or a discard).
  const selectedIds = visible.filter((t) => selected.has(t.id)).map((t) => t.id);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const filterByTag = (tag: string) => {
    if (!filters.tags.includes(tag)) onFiltersChange({ ...filters, tags: [...filters.tags, tag] });
  };
  const selectedTags = [
    ...new Set(visible.filter((t) => selected.has(t.id)).flatMap((t) => t.tags)),
  ].sort();

  const rowProps = {
    topics,
    now,
    staleAfterDays,
    onToggleSelect: toggle,
    onTagClick: filterByTag,
    activeTags: filters.tags,
    tagSuggestions: allTags,
  };

  // The Topics view always shows its columns, so new (empty) topics are visible too.
  if (tasks.length === 0 && mode !== 'topics') {
    return (
      <EmptyState title="Your bucket is empty">
        Click the TabBucket icon or press <span className="kbd">Alt</span>+
        <span className="kbd">Shift</span>+<span className="kbd">S</span> on any tab to save it
        here.
      </EmptyState>
    );
  }

  return (
    <div>
      <FilterBar
        filters={filters}
        onChange={onFiltersChange}
        topics={topics}
        tagSuggestions={openTags}
        hideTopic={mode === 'topics' || hideTopicFilter}
      >
        {mode === 'all' && (
          <select
            className="input"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            aria-label="Sort"
          >
            {Object.entries(SORT_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        )}
      </FilterBar>

      {selectedIds.length > 0 && (
        <BulkBar
          ids={selectedIds}
          topics={topics}
          tagSuggestions={allTags}
          selectedTags={selectedTags}
          total={visible.length}
          onClear={() => setSelected(new Set())}
          onSelectAll={() => setSelected(new Set(visible.map((t) => t.id)))}
        />
      )}

      {visible.length === 0 && (mode !== 'topics' || isFiltering(filters)) ? (
        <>
          {mode === 'topics' && (
            <div className="mb-4 flex">
              <NewTopic topicCount={topics.length} />
            </div>
          )}
          <EmptyState
            title={isFiltering(filters) ? 'No tasks match these filters' : 'Nothing here'}
          >
            {mode === 'next' && !isFiltering(filters) && 'All open tasks are snoozed.'}
          </EmptyState>
        </>
      ) : mode === 'topics' ? (
        <TopicsBoard
          topics={topics}
          tasks={visible}
          now={now}
          staleAfterDays={staleAfterDays}
          filtering={isFiltering(filters)}
          toolbarStart={<NewTopic topicCount={topics.length} />}
        />
      ) : (
        <>
          <p className="mb-2 text-xs text-zinc-500">
            {visible.length} task{visible.length === 1 ? '' : 's'}
            {mode === 'next' && ' · soonest deadline, then priority, then oldest'}
            {mode === 'next' && filtered.length > visible.length && (
              <>
                {' · '}
                {filtered.length - visible.length} snoozed hidden (
                <a className="underline" href="#/all">
                  see All
                </a>
                )
              </>
            )}
          </p>
          <ul className="space-y-2">
            {visible.map((t) => (
              <TaskRow key={t.id} task={t} selected={selected.has(t.id)} {...rowProps} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
