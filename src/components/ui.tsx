import { useState } from 'react';
import { DEADLINE_PRESETS, fromDateInputValue, toDateInputValue } from '@/lib/dates';
import { PRIORITY_LABELS, type Priority, type TaskKind, type Topic } from '@/lib/types';

export function TopicDot({ color, className = '' }: { color: string; className?: string }) {
  return (
    <span
      className={`inline-block size-2 shrink-0 rounded-full ${className}`}
      style={{ backgroundColor: color }}
    />
  );
}

export function TopicLabel({ topic }: { topic: Topic | undefined }) {
  if (!topic) return <span className="text-zinc-400">No topic</span>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <TopicDot color={topic.color} />
      {topic.name}
    </span>
  );
}

const PRIORITY_STYLES: Record<Priority, string> = {
  1: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  2: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  3: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${PRIORITY_STYLES[priority]}`}
    >
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

/**
 * The site icon saved with the task (a `data:` URL captured at save time), or the site's first
 * letter. Remote icon URLs are ignored on purpose, so showing the dashboard never contacts a site.
 */
export function Favicon({ url, src, size = 16 }: { url: string; src?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (!src?.startsWith('data:image/') || failed) {
    let letter = '?';
    try {
      letter = new URL(url).hostname.replace(/^www\./, '')[0]?.toUpperCase() ?? '?';
    } catch {}
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded bg-zinc-200 font-bold text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.6) }}
        aria-hidden
      >
        {letter}
      </span>
    );
  }
  return (
    <img
      src={src}
      width={size}
      height={size}
      alt=""
      className="shrink-0"
      onError={() => setFailed(true)}
    />
  );
}

const KIND_PATHS: Record<TaskKind, string> = {
  video: 'M4 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm12 5 5-3v10l-5-3',
  article: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',
  pdf: 'M6 3h9l4 4v14H6zM14 3v5h5M9 14h1.5a1.5 1.5 0 0 0 0-3H9v6',
  doc: 'M4 4h16v16H4zM8 9h8M8 13h8M8 17h5',
  other:
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18',
};

export function KindIcon({ kind, className = 'size-3.5' }: { kind: TaskKind; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden
    >
      <path d={KIND_PATHS[kind]} />
    </svg>
  );
}

export function PriorityPicker({
  value,
  onChange,
  showKeys = false,
}: {
  value: Priority;
  onChange: (p: Priority) => void;
  showKeys?: boolean;
}) {
  return (
    <div className="flex gap-1.5">
      {([1, 2, 3] as Priority[]).map((p) => (
        <button
          key={p}
          type="button"
          className={`chip ${value === p ? 'chip-active' : ''}`}
          onClick={() => onChange(p)}
        >
          {PRIORITY_LABELS[p]}
          {showKeys && <span className="kbd">{p}</span>}
        </button>
      ))}
    </div>
  );
}

export function DeadlinePicker({
  value,
  onChange,
  now,
}: {
  value: number | undefined;
  onChange: (deadline: number | undefined) => void;
  now: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        className={`chip ${value == null ? 'chip-active' : ''}`}
        onClick={() => onChange(undefined)}
      >
        None
      </button>
      {DEADLINE_PRESETS.map((preset) => {
        const v = preset.value(now);
        return (
          <button
            key={preset.label}
            type="button"
            className={`chip ${value === v ? 'chip-active' : ''}`}
            onClick={() => onChange(v)}
          >
            {preset.label}
          </button>
        );
      })}
      <input
        type="date"
        className="input py-0.5 text-xs"
        value={toDateInputValue(value)}
        onChange={(e) => onChange(fromDateInputValue(e.target.value))}
        aria-label="Custom deadline"
      />
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-zinc-300 p-10 text-center dark:border-zinc-700">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{children}</div>}
    </div>
  );
}
