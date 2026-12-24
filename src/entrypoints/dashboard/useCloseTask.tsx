import { addNote } from '@/lib/notes';
import { restoreTask, setStatus } from '@/lib/tasks';
import type { Task } from '@/lib/types';
import { useConfirm } from './confirm';
import { useToast } from './toast';

/**
 * Marks a task done or discarded after a confirmation. "Done" offers an optional
 * "What did you learn?" note. Resolves to true if the change was made.
 */
export function useCloseTask() {
  const confirm = useConfirm();
  const toast = useToast();

  return async (task: Task, status: 'done' | 'discarded'): Promise<boolean> => {
    const quoted = (
      <strong className="font-medium text-zinc-900 dark:text-zinc-100">{task.title}</strong>
    );
    const result = await confirm(
      status === 'done'
        ? {
            title: 'Mark as done?',
            message: <>{quoted} moves to the Archive.</>,
            confirmLabel: 'Mark done',
            noteField: {
              label: 'What did you learn? (optional)',
              placeholder: 'Saved as a note on this entry',
            },
          }
        : {
            title: 'Discard this entry?',
            message: <>{quoted} moves to the Archive. You can restore it from there.</>,
            confirmLabel: 'Discard',
            danger: true,
          },
    );
    if (!result) return false;
    await setStatus([task.id], status);
    if (result.note) await addNote(task.id, result.note);
    toast(
      status === 'done'
        ? result.note
          ? 'Marked as done, note saved'
          : 'Marked as done'
        : 'Discarded',
      () => restoreTask(task),
    );
    return true;
  };
}
