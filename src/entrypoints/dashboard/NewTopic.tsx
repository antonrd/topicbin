import { useState } from 'react';
import { topicColor } from '@/lib/db';
import { addTopic } from '@/lib/tasks';

/** "+ New topic" button that expands into a small form, then opens the new (empty) topic. */
export function NewTopic({ topicCount }: { topicCount: number }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');

  function close() {
    setOpen(false);
    setName('');
    setGoal('');
  }

  async function create() {
    if (!name.trim()) return;
    const topic = await addTopic(name, topicColor(topicCount), goal);
    close();
    window.location.hash = `#/topic/${topic.id}`;
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
        + New topic
      </button>
    );
  }

  return (
    <form
      className="w-full space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
      onKeyDown={(e) => e.key === 'Escape' && close()}
      aria-label="New topic"
    >
      <label className="block space-y-1">
        <span className="label">Topic name</span>
        <input
          autoFocus
          className="input w-full"
          placeholder="e.g. Standing desk, Learning Rust, Trip to Japan"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="block space-y-1">
        <span className="label">Goal (optional)</span>
        <textarea
          className="input w-full"
          rows={2}
          placeholder="What do you want to find out or achieve?"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
        />
      </label>
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary btn-sm" disabled={!name.trim()}>
          Create topic
        </button>
        <button type="button" className="btn btn-sm" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}
