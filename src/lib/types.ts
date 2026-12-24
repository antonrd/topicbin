export type TaskKind = 'video' | 'article' | 'pdf' | 'doc' | 'other';
export type TaskStatus = 'open' | 'done' | 'discarded';
/** 1 = high, 2 = medium, 3 = low */
export type Priority = 1 | 2 | 3;

export interface Task {
  id: string;
  url: string;
  /** Dedup key derived from `url` (tracking params, www, hash etc. stripped). */
  normalizedUrl: string;
  title: string;
  favIconUrl?: string;
  kind: TaskKind;
  topicId: string;
  priority: Priority;
  /** Normalised (lowercase, trimmed) free-form labels. Always present, possibly empty. */
  tags: string[];
  /** Epoch ms, end of the chosen day. */
  deadline?: number;
  /** Why the page was saved, written at save time. */
  intention?: string;
  /** Journal of thoughts and learnings, oldest first. Always present, possibly empty. */
  notes: Note[];
  status: TaskStatus;
  createdAt: number;
  /** Last time the task was saved, opened, edited or kept in triage. Drives staleness. */
  lastTouchedAt: number;
  snoozedUntil?: number;
  /** When the task was marked done or discarded. */
  closedAt?: number;
}

export interface Note {
  id: string;
  text: string;
  createdAt: number;
  updatedAt?: number;
}

export interface Topic {
  id: string;
  name: string;
  color: string;
  order: number;
  /** What you want to find out or achieve with this topic, like a small project brief. */
  goal?: string;
  /** Missing on topics created before goals existed. */
  createdAt?: number;
}

export interface Settings {
  /** Days without being touched before a task needs review; `null` turns that rule off. */
  staleAfterDays: number | null;
  defaultTopicId?: string;
  defaultPriority: Priority;
  closeTabAfterSave: boolean;
}

export const PRIORITY_LABELS: Record<Priority, string> = { 1: 'High', 2: 'Medium', 3: 'Low' };

export const KIND_LABELS: Record<TaskKind, string> = {
  video: 'Video',
  article: 'Article',
  pdf: 'PDF',
  doc: 'Document',
  other: 'Other',
};
