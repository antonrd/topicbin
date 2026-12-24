import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export interface ConfirmOptions {
  title: string;
  message?: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** Adds an optional text box; its trimmed content comes back as `note`. */
  noteField?: { label: string; placeholder?: string };
}

/** `null` when cancelled. */
export type ConfirmResult = { note: string } | null;

const ConfirmContext = createContext<(options: ConfirmOptions) => Promise<ConfirmResult>>(
  async () => ({ note: '' }),
);

export function useConfirm() {
  return useContext(ConfirmContext);
}

interface Pending extends ConfirmOptions {
  resolve: (result: ConfirmResult) => void;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<ConfirmResult>((resolve) => setPending({ ...options, resolve })),
    [],
  );

  const finish = (result: ConfirmResult) => {
    pending?.resolve(result);
    setPending(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && <ConfirmDialog {...pending} onFinish={finish} />}
    </ConfirmContext.Provider>
  );
}

function ConfirmDialog({
  title,
  message,
  confirmLabel,
  danger,
  noteField,
  onFinish,
}: ConfirmOptions & { onFinish: (result: ConfirmResult) => void }) {
  const [note, setNote] = useState('');
  const confirmButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!noteField) confirmButton.current?.focus();
  }, [noteField]);

  return (
    <DialogShell
      title={title}
      onCancel={() => onFinish(null)}
      onSubmit={() => onFinish({ note: note.trim() })}
    >
      {message && <div className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-300">{message}</div>}
      {noteField && (
        <label className="mt-4 block space-y-1">
          <span className="label">{noteField.label}</span>
          <textarea
            autoFocus
            className="input w-full"
            rows={3}
            placeholder={noteField.placeholder}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn" onClick={() => onFinish(null)}>
          Cancel
        </button>
        <button
          ref={confirmButton}
          type="button"
          className={`btn ${danger ? DANGER_BUTTON : 'btn-primary'}`}
          onClick={() => onFinish({ note: note.trim() })}
        >
          {confirmLabel}
        </button>
      </div>
    </DialogShell>
  );
}

export const DANGER_BUTTON =
  'border-red-600 bg-red-600 text-white hover:bg-red-700 dark:border-red-600 dark:bg-red-600 dark:hover:bg-red-500';

/** A centred modal with a backdrop. Escape (or a backdrop click) cancels, Cmd/Ctrl+Enter submits. */
export function DialogShell({
  title,
  onCancel,
  onSubmit,
  children,
}: {
  title: React.ReactNode;
  onCancel: () => void;
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  // Escape and Cmd/Ctrl+Enter only reach the dialog while focus is inside it. Dialogs built on
  // this can still focus a field (autoFocus) or button (in their own effect, which runs later).
  useEffect(() => {
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal
      aria-labelledby="confirm-title"
      onKeyDown={(e) => {
        // Keep page-level shortcuts (triage keys, the notes drawer's Escape) out of the dialog.
        e.stopPropagation();
        if (e.key === 'Escape') onCancel();
        else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onSubmit();
      }}
    >
      <div className="absolute inset-0 bg-black/40" onClick={onCancel} />
      <div
        ref={panel}
        tabIndex={-1}
        className="relative w-full max-w-md rounded-xl bg-white p-5 text-left shadow-2xl outline-none dark:bg-zinc-900"
      >
        <h2 id="confirm-title" className="text-base font-semibold">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
