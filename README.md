# Topicbin

A Chrome extension for people with too many open tabs. Each tab you keep "for later" is really a
task, so Topicbin turns the tab into one: you give it a topic, a priority and optionally a deadline,
and the tab closes. Later you pick tasks from a dashboard, and a review mode pushes you to drop the
ones that went stale.

## Features

- **Save & close in one keystroke**: the popup (`Alt+Shift+S`) pre-fills the tab. Pick a topic
  (`←`/`→`) and a priority (`1`/`2`/`3`), add an optional deadline and note, then press `Enter`.
- **Quick save** (`Alt+Shift+Q`) or the right-click menu saves with your default topic and priority
  and closes the tab. You can also right-click a link to save it without opening it. On a page or
  link that is already saved, they don't save it again: the tab stays open and Topicbin shows its
  entry instead.
- **Topics as small projects**: start a topic before you have anything in it (_Topics → New
  topic_), give it an optional goal ("Pick a standing desk under €500"), then pile pages into it.
  Each topic has its own page with its goal, its open pages (searchable and filterable) and the
  ones you've finished. You can pre-select it for new saves while you research, and the popup
  shows the goal of the selected topic as a reminder. Deleting a topic (on the Topics screen, its
  page or in Settings) asks whether to move its pages to another topic or delete them with it,
  and can be undone right after.
- **Tags**: add any number per task, alongside its topic, e.g. `#rust #conference #weekend`. Type
  and press Enter or a comma; existing tags autocomplete. Click a tag anywhere to filter by it,
  combine several (_match all_ or _match any_), tag many tasks at once with bulk actions, and
  rename/merge/delete tags in Settings.
- **Notes**: write down _why_ you're saving a page right in the popup. In the dashboard, the notes
  panel (or `N` during review) keeps a dated journal of thoughts and learnings for each entry: add
  with ⌘/Ctrl+Enter, edit, delete with undo. Links in notes are clickable. Opening the popup on a page
  you saved before lets you add a note right there. Marking a task done asks "What did you learn?",
  and archived tasks keep their notes. Search covers notes too.
- **Already saved?** Opening the popup on a saved page shows its stage ("Open" or
  "You finished this on…"). From there you can mark it done or discard it (with confirmation,
  closing the tab or keeping it open), or jump to its page in Topicbin.
- **Entry page** (`#/task/<id>` in the dashboard): one page per saved URL with all its details,
  stage actions (done, discard, snooze, reopen, delete), dates, "why I saved this" and the notes
  journal. Reachable from the popup, the notes panel and the row editor.
- **One entry per page**: saving the same page again (even with other `utm_*`/`fbclid` params, or a
  `youtu.be` link to the same video) updates its entry, and if that entry was archived, brings it
  back with its notes. Restoring an archived copy of a page that's open again merges the two.
- **Dashboard** (`Alt+Shift+D`):
  - Views: _Up next_ (soonest deadline → priority → oldest), _Topics_ (one compact row per topic with its page
    count; expand a topic, or _Expand all_, to see its pages as cards you scroll sideways; click a
    card for details, ↗ to open the site) and _All_.
  - Filtering by tags, topic, priority, type, deadline, age and "needs review", plus full-text search.
  - Inline editing, bulk actions and undo.
- **Review (triage)**: a task needs review when its deadline passed or its snooze ran out. You can
  also have untouched tasks come up after N days (_Settings → Needs review after_); this is off by
  default, so Topicbin works as a plain organiser unless you opt in. The toolbar badge shows how many tasks need review.
  Review mode shows them one at a time, with a list of the whole round beside the card (click any
  item to jump to it; badges show what you decided). Move with the ‹ Previous / Next › buttons or
  `←`/`→` without changing anything; skipped items can be revisited from the end screen. Keys:
  `O` open · `K` keep · `X` done · `S`/`M` snooze a week/month · `D` discard · `N` notes · `U` undo.
- **Archive** of done and discarded tasks, with restore.
- **Confirmations** before marking done, discarding or deleting (review mode skips them for speed;
  it has undo instead).
- **Local only**: data lives in IndexedDB in your browser profile. Use _Settings → Backup_ to
  export and import JSON. Uninstalling the extension deletes the data, so export first.

## Permissions

Topicbin installs without any permission warnings. It asks for `activeTab` (access to the
current tab only at the moment you click the icon, press a Topicbin shortcut or use its
right-click menu), `storage` and `unlimitedStorage` (your data, kept locally), `contextMenus` and
`alarms` (hourly refresh of the review count). Site icons are captured when you save a page and
stored with it, so the dashboard never contacts other websites.

## Install (unpacked)

```sh
npm install
npm run build
```

Then open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and choose
`.output/chrome-mv3`. Pin the icon to the toolbar. Change shortcuts at `chrome://extensions/shortcuts`.

## Development

| Command                        | What it does                                                      |
| ------------------------------ | ----------------------------------------------------------------- |
| `npm run dev`                  | Starts WXT with hot reload and opens a browser with the extension |
| `npm run build`                | Production build into `.output/chrome-mv3`                        |
| `TOPICBIN_E2E=1 npm run build` | Build for browser tests only (adds `tabs`; never publish it)      |
| `npm run zip`                  | Zip for the Chrome Web Store                                      |
| `npm test`                     | Unit tests (Vitest, fake IndexedDB, fake browser APIs)            |
| `npm run compile`              | Type check                                                        |
| `npm run icons`                | Regenerates `public/icon/*.png`                                   |

Stack: [WXT](https://wxt.dev) (Manifest V3), React, TypeScript, Tailwind CSS, Dexie (IndexedDB).

```
src/
  entrypoints/
    background.ts      shortcuts, context menus, hourly badge refresh
    popup/             quick-save form
    dashboard/         Up next / Topics / All / Review / Archive / Settings / entry & topic pages
  lib/
    db.ts              Dexie schema (tasks, topics)
    tasks.ts           save (with dedup), edit, status, snooze, topics
    tags.ts            tag normalisation, bulk add/remove, rename/merge, delete
    notes.ts           notes journal: add, edit, delete, restore
    merge.ts           one-task-per-page merging
    stale.ts           "needs review" rules
    url.ts             URL normalisation and type detection
    exportImport.ts    JSON backup format
  components/ui.tsx    shared UI pieces
tests/                 unit tests
```

## Roadmap

- Deadline notifications
- Sync across devices
- Firefox build
- Capture the YouTube timestamp when saving
- Topic suggestions
- Chrome Web Store release

## License

[MIT](LICENSE)
