# Chrome Web Store listing

Everything needed to fill in the Chrome Web Store Developer Dashboard for Topicbin.

| File                            | Where it goes                                                  |
| ------------------------------- | -------------------------------------------------------------- |
| `.output/topicbin-*-chrome.zip` | _Package_: upload (made by `npm run zip`, not checked in)      |
| `icon-128.png`                  | _Store listing → Store icon_ (96×96 artwork, 16px padding)     |
| `screenshots/*.png`             | _Store listing → Screenshots_, in file-name order (1280×800)   |
| `promo-small-440x280.png`       | _Store listing → Small promo tile_ (optional, helps placement) |

Privacy policy: <https://antonrd.github.io/privacy-policy/topicbin-privacy-policy.html> (source in
the `antonrd/privacy-policy` repo).

## Store listing

**Name:** Topicbin (from the manifest)

**Summary:** taken from the manifest `description` in `wxt.config.ts` (at most 132 characters).

**Category:** Productivity → Workflow & Planning

**Language:** English

**Detailed description:**

```text
Topicbin turns the tabs you keep open "for later" into a tidy collection you can actually come back to.

Save a tab, give it a topic, and close it. Topics work like small research projects: start one with a goal ("Pick a standing desk under €500"), then collect pages into it as you find them. When you come back, everything you gathered is there, with your notes.

What you can do
• Save and close in one step: click the icon or press Alt+Shift+S, pick a topic, press Enter. Alt+Shift+Q saves without the popup.
• Right-click any page or link to save it.
• Add tags, a priority and a deadline, and write down why you saved the page.
• Keep notes and learnings for each page. They stay with it after you mark it done.
• See all your topics at a glance and expand one to see its pages as cards.
• "Up next" lists the pages with the nearest deadlines and highest priority first.
• Review overdue pages one at a time: keep, snooze, finish or discard each. Optionally, pages you haven't touched for a while come up for review too.
• Search titles, addresses, notes and tags, and filter by topic, tag, priority, type and deadline.
• Saving a page you already saved opens its entry instead of creating a duplicate.
• Export everything to a file and import it again.

Private by design
Everything stays in your browser, on your device. No account, no servers, no analytics. Topicbin only sees a tab when you click its icon, use its shortcut or its right-click menu, so it installs without any permission warnings.

The source code is open, so you can check this yourself: https://github.com/antonrd/topicbin
```

**Homepage URL:** https://github.com/antonrd/topicbin

**Support URL:** https://github.com/antonrd/topicbin/issues

## Privacy practices

**Single purpose:**

```text
Topicbin saves browser tabs as tasks organised by topic (with notes, tags, priority and deadline), closes them, and helps the user find, review and finish them later.
```

**Permission justifications:**

| Permission         | Justification                                                                                                                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `activeTab`        | Reads the URL and title of the current tab only when the user clicks the toolbar icon, presses a Topicbin keyboard shortcut or picks a Topicbin item in the right-click menu, so the page can be saved, and closes that tab afterwards if the user chose "Save & close". |
| `storage`          | Keeps the user's Topicbin settings (default topic and priority, review interval, whether to close tabs after saving) in chrome.storage.local.                                                                                                                            |
| `unlimitedStorage` | Saved pages, notes and site icons are stored in IndexedDB on the user's device. A long-term collection can exceed the default quota, and hitting it would mean losing the user's notes.                                                                                  |
| `contextMenus`     | Adds "Save tab to Topicbin" and "Save link to Topicbin" to the page and link right-click menus, and "Open Topicbin dashboard" to the toolbar icon's menu.                                                                                                                |
| `alarms`           | Updates the toolbar badge once an hour with the number of saved pages due for review, so the count stays correct as deadlines pass.                                                                                                                                      |

No host permissions are requested.

**Remote code:** No, I am not using remote code. All JavaScript is bundled in the package.

**Data usage:** Topicbin stores saved pages, notes and settings only on the user's device and sends
nothing anywhere, so no data types are checked. If the dashboard offers "I do not collect any user
data", select it. Tick all three certifications (no selling or transfer, no unrelated use, no use
for creditworthiness or lending).

## Distribution

Free, all regions. Visibility: _Public_, or _Unlisted_ for a quiet first release that only people
with the link can install.

## Releasing an update

1. Bump `version` in `package.json` (the manifest takes it from there).
2. `npm test && npm run zip`
3. Dashboard → Package → Upload new package → Submit for review.

Screenshots are rendered from demo data with a Playwright script (not checked in). Regenerate them
when the interface changes noticeably.
