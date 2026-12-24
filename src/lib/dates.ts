export const DAY = 86_400_000;

export function endOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

/** `YYYY-MM-DD` in local time, for <input type="date">. */
export function toDateInputValue(ms: number | undefined): string {
  if (ms == null) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromDateInputValue(value: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return undefined;
  return endOfDay(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime());
}

export interface DeadlinePreset {
  label: string;
  value: (now: number) => number;
}

export const DEADLINE_PRESETS: DeadlinePreset[] = [
  { label: 'Today', value: (now) => endOfDay(now) },
  { label: 'Tomorrow', value: (now) => endOfDay(now + DAY) },
  {
    label: 'Weekend',
    value: (now) => {
      const day = new Date(now).getDay(); // 0 = Sunday
      return endOfDay(now + ((7 - day) % 7) * DAY);
    },
  },
  { label: 'Next week', value: (now) => endOfDay(now + 7 * DAY) },
  { label: 'In a month', value: (now) => endOfDay(now + 30 * DAY) },
];

/** Compact age: "today", "3d", "2w", "5mo", "1y". */
export function formatAge(since: number, now: number): string {
  const days = Math.floor((now - since) / DAY);
  if (days < 1) return 'today';
  if (days < 14) return `${days}d`;
  if (days < 60) return `${Math.floor(days / 7)}w`;
  if (days < 365) return `${Math.floor(days / 30)}mo`;
  return `${Math.floor(days / 365)}y`;
}

/** "today" or "3d ago". */
export function formatAgo(since: number, now: number): string {
  const age = formatAge(since, now);
  return age === 'today' ? age : `${age} ago`;
}

/** Human deadline relative to now: "today", "tomorrow", "in 5d", "2d overdue". */
export function formatDeadline(deadline: number, now: number): string {
  const days = Math.round((endOfDay(deadline) - endOfDay(now)) / DAY);
  if (deadline < now) return days === 0 ? 'overdue' : `${-days}d overdue`;
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 14) return `in ${days}d`;
  return new Date(deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
