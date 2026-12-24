import { useEffect, useRef, useState } from 'react';
import { browser, type Browser } from 'wxt/browser';
import { TopicDot } from '@/components/ui';
import { db, TOPIC_COLORS, topicColor } from '@/lib/db';
import { exportData, importData, parseImport, type ExportFile } from '@/lib/exportImport';
import { useTagCounts } from '@/lib/hooks';
import { settingsItem, updateSettings } from '@/lib/settings';
import { deleteTag, normalizeTag, renameTag } from '@/lib/tags';
import { addTopic, reorderTopics, updateTopic } from '@/lib/tasks';
import { PRIORITY_LABELS, type Priority, type Settings, type Topic } from '@/lib/types';
import { useLiveQuery } from 'dexie-react-hooks';
import { DeleteTopicButton } from './DeleteTopic';
import { useToast } from './toast';

export function SettingsView({ settings, topics }: { settings: Settings; topics: Topic[] }) {
  return (
    <div className="max-w-3xl space-y-8">
      <General settings={settings} topics={topics} />
      <Topics topics={topics} />
      <Tags />
      <Shortcuts />
      <Data settings={settings} />
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="text-base font-semibold">{title}</h2>
      {description && (
        <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">{description}</p>
      )}
      <div className="mt-3 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        {children}
      </div>
    </section>
  );
}

function General({ settings, topics }: { settings: Settings; topics: Topic[] }) {
  const shown = (days: number | null) => (days == null ? '' : String(days));
  const [staleDays, setStaleDays] = useState(shown(settings.staleAfterDays));
  useEffect(() => setStaleDays(shown(settings.staleAfterDays)), [settings.staleAfterDays]);

  return (
    <Section title="General">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="label">Needs review after (days)</span>
          <input
            type="number"
            min={0}
            max={365}
            className="input w-full"
            placeholder="Never"
            value={staleDays}
            onChange={(e) => setStaleDays(e.target.value)}
            onBlur={() => {
              // Empty means "never": items only come up for review via deadlines and snoozes.
              if (staleDays.trim() === '') {
                void updateSettings({ staleAfterDays: null });
                return;
              }
              const n = Math.min(365, Math.max(0, Math.round(Number(staleDays))));
              if (Number.isFinite(n)) void updateSettings({ staleAfterDays: n });
              else setStaleDays(shown(settings.staleAfterDays));
            }}
          />
          <span className="block text-xs text-zinc-500">
            {settings.staleAfterDays == null
              ? 'Off: tasks only come up for review when a deadline passes or a snooze ends.'
              : 'Untouched tasks older than this come up for review. Leave empty to turn this off.'}
          </span>
        </label>
        <label className="space-y-1">
          <span className="label">Default topic</span>
          <select
            className="input w-full"
            value={settings.defaultTopicId ?? topics[0]?.id}
            onChange={(e) => void updateSettings({ defaultTopicId: e.target.value })}
          >
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <span className="block text-xs text-zinc-500">
            Used by quick save and pre-selected in the popup.
          </span>
        </label>
        <label className="space-y-1">
          <span className="label">Default priority</span>
          <select
            className="input w-full"
            value={settings.defaultPriority}
            onChange={(e) =>
              void updateSettings({ defaultPriority: Number(e.target.value) as Priority })
            }
          >
            {([1, 2, 3] as Priority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-start gap-2 pt-5">
          <input
            type="checkbox"
            className="mt-0.5 accent-indigo-600"
            checked={settings.closeTabAfterSave}
            onChange={(e) => void updateSettings({ closeTabAfterSave: e.target.checked })}
          />
          <span className="text-sm">
            Close the tab after saving
            <span className="block text-xs text-zinc-500">
              Applies to quick save, the context menu and the popup's Enter key.
            </span>
          </span>
        </label>
      </div>
    </Section>
  );
}

function Topics({ topics }: { topics: Topic[] }) {
  const counts = useLiveQuery(async () => {
    const open = await db.tasks.where('status').equals('open').toArray();
    return open.reduce<Record<string, number>>(
      (acc, t) => ({ ...acc, [t.topicId]: (acc[t.topicId] ?? 0) + 1 }),
      {},
    );
  }, []);
  const [newName, setNewName] = useState('');

  function move(index: number, delta: number) {
    const ids = topics.map((t) => t.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + delta, 0, id!);
    void reorderTopics(ids);
  }

  return (
    <Section
      title="Topics"
      description="Group your pages by subject or project. When you delete a topic, you choose whether its pages move to another topic or are deleted with it."
    >
      <ul className="space-y-2">
        {topics.map((t, i) => (
          <li key={t.id} className="flex flex-wrap items-center gap-2">
            <ColorPicker value={t.color} onChange={(color) => void updateTopic(t.id, { color })} />
            <input
              className="input min-w-0 flex-1"
              defaultValue={t.name}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (name && name !== t.name) void updateTopic(t.id, { name });
                else e.target.value = t.name;
              }}
              aria-label="Topic name"
            />
            <span className="w-16 text-right text-xs text-zinc-500">
              {counts?.[t.id] ?? 0} open
            </span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              disabled={i === 0}
              onClick={() => move(i, -1)}
              aria-label="Move up"
            >
              ↑
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              disabled={i === topics.length - 1}
              onClick={() => move(i, 1)}
              aria-label="Move down"
            >
              ↓
            </button>
            <DeleteTopicButton topic={t} topics={topics} />
          </li>
        ))}
      </ul>
      <form
        className="mt-4 flex gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newName.trim()) return;
          void addTopic(newName, topicColor(topics.length));
          setNewName('');
        }}
      >
        <input
          className="input flex-1"
          placeholder="New topic name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit" className="btn" disabled={!newName.trim()}>
          Add topic
        </button>
      </form>
    </Section>
  );
}

export function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        className="flex size-8 items-center justify-center rounded-md border border-zinc-300 dark:border-zinc-700"
        onClick={() => setOpen((v) => !v)}
        aria-label="Change color"
      >
        <TopicDot color={value} className="size-3.5" />
      </button>
      {open && (
        <div className="absolute top-9 left-0 z-10 flex gap-1.5 rounded-md border border-zinc-200 bg-white p-2 shadow-md dark:border-zinc-700 dark:bg-zinc-900">
          {TOPIC_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`size-5 rounded-full ${c === value ? 'ring-2 ring-zinc-900 ring-offset-1 dark:ring-white' : ''}`}
              style={{ backgroundColor: c }}
              onClick={() => {
                onChange(c);
                setOpen(false);
              }}
              aria-label={c}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Tags() {
  const toast = useToast();
  const tagCounts = useTagCounts();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  async function rename(from: string, raw: string) {
    const to = normalizeTag(raw);
    if (!to || to === from) return;
    const merging = tagCounts?.some((c) => c.tag === to);
    await renameTag(from, to);
    toast(merging ? `Merged #${from} into #${to}` : `Renamed #${from} to #${to}`);
  }

  return (
    <Section
      title="Tags"
      description="Labels you add while saving. Rename a tag onto an existing one to merge them."
    >
      {!tagCounts?.length ? (
        <p className="text-sm text-zinc-500">
          No tags yet. Add them in the popup when saving a tab, or in a task's editor.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {tagCounts.map(({ tag, open, total }) => (
            <li key={tag} className="flex flex-wrap items-center gap-2 py-1.5">
              <span className="text-zinc-400">#</span>
              <input
                key={tag}
                className="input min-w-0 flex-1 py-1"
                defaultValue={tag}
                aria-label={`Rename tag ${tag}`}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                onBlur={(e) => {
                  if (normalizeTag(e.target.value) && normalizeTag(e.target.value) !== tag) {
                    void rename(tag, e.target.value);
                  } else {
                    e.target.value = tag;
                  }
                }}
              />
              <span className="w-28 text-right text-xs text-zinc-500">
                {open} open{total > open ? ` · ${total - open} archived` : ''}
              </span>
              {confirmDelete === tag ? (
                <span className="flex items-center gap-1.5 text-xs">
                  Remove from {total} task{total === 1 ? '' : 's'}?
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={async () => {
                      await deleteTag(tag);
                      setConfirmDelete(null);
                      toast(`Deleted #${tag}`);
                    }}
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setConfirmDelete(null)}
                  >
                    Cancel
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost text-red-600 dark:text-red-400"
                  onClick={() => setConfirmDelete(tag)}
                >
                  Delete
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Shortcuts() {
  const [commands, setCommands] = useState<Browser.commands.Command[]>([]);
  useEffect(() => {
    void browser.commands.getAll().then(setCommands);
  }, []);

  return (
    <Section
      title="Keyboard shortcuts"
      description="Chrome manages these. Change them on the Chrome shortcuts page."
    >
      <ul className="space-y-1.5 text-sm">
        {commands.map((c) => (
          <li key={c.name} className="flex items-center justify-between gap-4">
            <span>{c.description || 'Open the save popup'}</span>
            {c.shortcut ? (
              <span className="kbd text-xs">{c.shortcut}</span>
            ) : (
              <span className="text-xs text-zinc-500">Not set</span>
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="btn btn-sm mt-3"
        onClick={() => void browser.tabs.create({ url: 'chrome://extensions/shortcuts' })}
      >
        Change shortcuts
      </button>
    </Section>
  );
}

function Data({ settings }: { settings: Settings }) {
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ExportFile | null>(null);
  const [error, setError] = useState<string>();
  const stats = useLiveQuery(async () => {
    const all = await db.tasks.toArray();
    return {
      open: all.filter((t) => t.status === 'open').length,
      done: all.filter((t) => t.status === 'done').length,
      discarded: all.filter((t) => t.status === 'discarded').length,
    };
  }, []);

  async function download() {
    const data = await exportData(settings);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `topicbin-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function onFile(file: File) {
    setError(undefined);
    try {
      setPending(parseImport(await file.text()));
    } catch (e) {
      setError((e as Error).message);
    }
    if (fileInput.current) fileInput.current.value = '';
  }

  async function runImport(mode: 'merge' | 'replace') {
    if (!pending) return;
    const result = await importData(pending, mode);
    if (mode === 'replace' && pending.settings) await settingsItem.setValue(pending.settings);
    setPending(null);
    toast(
      `Imported ${result.tasks} tasks and ${result.topics} topics` +
        (result.merged
          ? `, merged ${result.merged} duplicate${result.merged === 1 ? '' : 's'}`
          : ''),
    );
  }

  return (
    <Section
      title="Backup"
      description="Everything is stored only in this browser profile. Export a backup now and then. Uninstalling the extension deletes your data."
    >
      {stats && (
        <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-300">
          {stats.open} open · {stats.done} done · {stats.discarded} discarded
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => void download()}>
          Export JSON
        </button>
        <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
          Import JSON…
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])}
        />
      </div>
      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
      {pending && (
        <div className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
          <p>
            The file has <strong>{pending.tasks.length} tasks</strong> and{' '}
            <strong>{pending.topics.length} topics</strong>
            {pending.exportedAt && ` (exported ${new Date(pending.exportedAt).toLocaleString()})`}.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => void runImport('merge')}
            >
              Merge with my data
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => void runImport('replace')}
            >
              Replace all my data
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </Section>
  );
}
