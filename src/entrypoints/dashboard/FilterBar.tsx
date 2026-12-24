import {
  KIND_LABELS,
  PRIORITY_LABELS,
  type Priority,
  type TaskKind,
  type Topic,
} from '@/lib/types';
import { TagInput } from '@/components/tags';
import { EMPTY_FILTERS, isFiltering, type Filters } from './filters';

export function FilterBar({
  filters,
  onChange,
  topics,
  tagSuggestions,
  hideTopic,
  children,
}: {
  filters: Filters;
  onChange: (f: Filters) => void;
  topics: Topic[];
  tagSuggestions: string[];
  hideTopic?: boolean;
  children?: React.ReactNode;
}) {
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) =>
    onChange({ ...filters, [key]: value });

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <input
        type="search"
        className="input w-full sm:w-64"
        placeholder="Search titles, notes, URLs…"
        value={filters.search}
        onChange={(e) => set('search', e.target.value)}
        aria-label="Search"
      />
      <TagInput
        className="w-full sm:w-auto sm:min-w-56"
        value={filters.tags}
        onChange={(tags) => set('tags', tags)}
        suggestions={tagSuggestions}
        allowNew={false}
        placeholder="Filter by tags…"
        aria-label="Filter by tags"
      />
      {filters.tags.length > 1 && (
        <div className="inline-flex overflow-hidden rounded-md border border-zinc-300 text-xs dark:border-zinc-700">
          {(['all', 'any'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`px-2 py-1.5 ${
                filters.tagMode === mode
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
              onClick={() => set('tagMode', mode)}
              title={
                mode === 'all'
                  ? 'Tasks with every selected tag'
                  : 'Tasks with at least one selected tag'
              }
            >
              Match {mode}
            </button>
          ))}
        </div>
      )}
      {!hideTopic && (
        <select
          className="input"
          value={filters.topicId}
          onChange={(e) => set('topicId', e.target.value)}
          aria-label="Topic"
        >
          <option value="all">All topics</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      )}
      <select
        className="input"
        value={filters.priority}
        onChange={(e) =>
          set('priority', e.target.value === 'all' ? 'all' : (Number(e.target.value) as Priority))
        }
        aria-label="Priority"
      >
        <option value="all">Any priority</option>
        {([1, 2, 3] as Priority[]).map((p) => (
          <option key={p} value={p}>
            {PRIORITY_LABELS[p]}
          </option>
        ))}
      </select>
      <select
        className="input"
        value={filters.kind}
        onChange={(e) => set('kind', e.target.value as TaskKind | 'all')}
        aria-label="Type"
      >
        <option value="all">Any type</option>
        {Object.entries(KIND_LABELS).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </select>
      <select
        className="input"
        value={filters.due}
        onChange={(e) => set('due', e.target.value as Filters['due'])}
        aria-label="Deadline"
      >
        <option value="any">Any deadline</option>
        <option value="overdue">Overdue</option>
        <option value="week">Due within a week</option>
        <option value="has">Has a deadline</option>
        <option value="none">No deadline</option>
      </select>
      <select
        className="input"
        value={filters.age}
        onChange={(e) => set('age', e.target.value as Filters['age'])}
        aria-label="Age"
      >
        <option value="any">Any age</option>
        <option value="7">Older than a week</option>
        <option value="30">Older than a month</option>
        <option value="90">Older than 3 months</option>
      </select>
      <label className="inline-flex items-center gap-1.5 text-sm">
        <input
          type="checkbox"
          className="accent-indigo-600"
          checked={filters.staleOnly}
          onChange={(e) => set('staleOnly', e.target.checked)}
        />
        Needs review
      </label>
      {isFiltering(filters) && (
        <button
          type="button"
          className="btn btn-sm btn-ghost"
          onClick={() => onChange(EMPTY_FILTERS)}
        >
          Reset
        </button>
      )}
      {children && <div className="ml-auto">{children}</div>}
    </div>
  );
}
