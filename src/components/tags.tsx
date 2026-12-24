import { useId, useState } from 'react';
import { normalizeTag } from '@/lib/tags';

export function TagChip({
  tag,
  onClick,
  onRemove,
  active,
}: {
  tag: string;
  onClick?: () => void;
  onRemove?: () => void;
  active?: boolean;
}) {
  const base = `inline-flex max-w-full items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
    active
      ? 'bg-indigo-600 text-white dark:bg-indigo-500'
      : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
  }`;
  const label = <span className="truncate">#{tag}</span>;
  return (
    <span className={base}>
      {onClick ? (
        <button
          type="button"
          className="truncate hover:underline"
          onClick={onClick}
          title={`Filter by #${tag}`}
        >
          #{tag}
        </button>
      ) : (
        label
      )}
      {onRemove && (
        <button
          type="button"
          className="-mr-0.5 ml-0.5 rounded px-0.5 opacity-60 hover:opacity-100"
          onClick={onRemove}
          aria-label={`Remove tag ${tag}`}
        >
          ×
        </button>
      )}
    </span>
  );
}

interface TagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  /** Known tags, most relevant first. */
  suggestions: string[];
  /** When false, only tags from `suggestions` can be picked (used for filtering). */
  allowNew?: boolean;
  placeholder?: string;
  /** Called on Enter while the text field is empty (e.g. to submit the surrounding form). */
  onEnterEmpty?: () => void;
  className?: string;
  'aria-label'?: string;
}

/** Chips plus a text field. Enter, comma or Tab adds a tag; Backspace on empty removes the last one. */
export function TagInput({
  value,
  onChange,
  suggestions,
  allowNew = true,
  placeholder = 'Add tags…',
  onEnterEmpty,
  className = '',
  'aria-label': ariaLabel = 'Tags',
}: TagInputProps) {
  const listId = useId();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [highlight, setHighlight] = useState(-1);

  const query = normalizeTag(text);
  const matches = suggestions
    .filter((s) => !value.includes(s) && (!query || s.includes(query)))
    .sort((a, b) => Number(b.startsWith(query)) - Number(a.startsWith(query)))
    .slice(0, 8);
  const open = focused && matches.length > 0;

  function add(tag: string) {
    const t = normalizeTag(tag);
    if (t && !value.includes(t)) onChange([...value, t]);
    setText('');
    setHighlight(-1);
  }

  /** Adds the highlighted suggestion, else the typed text (or the best match when new tags aren't allowed). */
  function commit(): boolean {
    if (highlight >= 0 && matches[highlight]) {
      add(matches[highlight]);
      return true;
    }
    if (!query) return false;
    if (allowNew) add(query);
    else if (matches[0]) add(matches[0]);
    else return false;
    return true;
  }

  return (
    <div className={`relative ${className}`}>
      <div className="input flex min-h-[34px] flex-wrap items-center gap-1 py-1">
        {value.map((tag) => (
          <TagChip key={tag} tag={tag} onRemove={() => onChange(value.filter((t) => t !== tag))} />
        ))}
        <input
          className="min-w-[6rem] flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-400"
          value={text}
          placeholder={value.length ? '' : placeholder}
          aria-label={ariaLabel}
          aria-autocomplete="list"
          aria-controls={open ? listId : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            if (allowNew && query) add(query);
            else setText('');
          }}
          onChange={(e) => {
            if (e.target.value.endsWith(',')) {
              add(e.target.value.slice(0, -1));
            } else {
              setText(e.target.value);
              setHighlight(-1);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              if (!commit()) onEnterEmpty?.();
            } else if (e.key === 'Tab' && query) {
              if (commit()) e.preventDefault();
            } else if (e.key === 'Backspace' && !text && value.length) {
              onChange(value.slice(0, -1));
            } else if (e.key === 'ArrowDown' && open) {
              e.preventDefault();
              setHighlight((h) => (h + 1) % matches.length);
            } else if (e.key === 'ArrowUp' && open) {
              e.preventDefault();
              setHighlight((h) => (h <= 0 ? matches.length - 1 : h - 1));
            } else if (e.key === 'Escape') {
              // Leave the field (so single-key shortcuts work again); first Escape only clears text.
              if (text || open) {
                e.preventDefault();
                e.stopPropagation();
              }
              setText('');
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
      </div>
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full left-0 z-20 mt-1 max-h-56 w-full min-w-[12rem] overflow-auto rounded-md border border-zinc-200 bg-white py-1 text-sm shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
        >
          {matches.map((tag, i) => (
            <li
              key={tag}
              role="option"
              aria-selected={i === highlight}
              className={`cursor-pointer px-2.5 py-1 ${
                i === highlight
                  ? 'bg-indigo-50 dark:bg-indigo-950'
                  : 'hover:bg-zinc-50 dark:hover:bg-zinc-800'
              }`}
              onMouseDown={(e) => {
                e.preventDefault(); // keep focus in the input
                add(tag);
              }}
            >
              #{tag}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
