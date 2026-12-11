# Site walks: kept in the phone's large store (12/11)

The first change Agility made to the site walk itself, after Andrew's 12/11 rule: "now that they have been tested and integrated into agility, now they can be modified by us."

## What Andrew asked

He showed the "nearly out of room" warning and asked, "We need more space for walks. Is there an archive option that could save space?" He then asked whether walks in places with poor phone signal are safer "completely in browser or on the phone's device", and said "Do it" to two changes:

1. move walks from localStorage (about 5 MB) into IndexedDB;
2. ask the browser to keep the site walk's data.

## What changed

Both stores are on the phone. Nothing about sending changed: a walk is saved on the phone first and sent to Agility when there is signal.

- **Where walks are kept.** Walks used to be kept in localStorage under `wilson-site-walk-v1`. They are now in IndexedDB: database `wilson-site-walk-walks`, store `kv`, under the same key. IndexedDB takes as much room as the phone can spare instead of about 5 MB. Photographs were already in IndexedDB and have not moved.
- **Moving the walks.** The first time a phone or computer opens a site walk page on the new code, its walks are copied into IndexedDB. Once that copy is confirmed, the old localStorage copy is removed.
- **A quick copy keeps taps safe.** IndexedDB saves in the background, so each save is also written straight away to localStorage under `wilson-site-walk-v1-pending`, when it fits. That copy is removed once IndexedDB has the save. If the page closed first, the quick copy is newer, so it is used the next time the page opens.
- **Leaving a page waits for the save.** For a walk too big for the quick copy, three things wait up to 3 seconds for the save to finish before the page is left: tapping a link to another site walk page, the tool's own page changes (`goto`), and closing the tab mid-save, which asks first.
- **Walks written the old way are merged in.** A walk can still be written under the old key: by a page still running last release's scripts, or by a browser where IndexedDB will not open. On the next start that walk is merged in one walk at a time, and for a walk held in both places the copy changed last is kept. Nothing is dropped. The one thing that can happen is that a walk deleted at that moment comes back.
- **Asking to keep the data.** Each page calls `navigator.storage.persist()`. A browser may clear a website's data when the phone is short of room, and an iPhone clears a website's data when the site has gone unused for a while. A site added to the Home Screen is the most likely to have the request granted and is not cleared that way. On Firefox the request shows a prompt.
- **Pages draw after the walks are read.** The three pages call `WILSON_SW.ready()` before drawing. If last release's scripts are still in the phone's offline copy, they have no `ready()`, and the page draws at once the old way. That only happens on the one load before the new release is installed.
- **The room warnings.** The "nearly out of room" warning at 3 MB and the "roughly 5 MB" wording now show only where walks are still in localStorage. The "out of room" warning still shows if a save is ever refused.
- **The release stamp.** `site-walk-sw.js` has the new stamp `wilson-site-walk-agility-0.9.90-a1-<core hash>`. Phones only take new pages when this stamp changes.

`storageState()` now also returns `where`: `"idb"`, or `"ls"` for the old store. It also returns `kept`: whether the browser agreed to keep the data, or `null` until the browser answers.

## Files

- `site-walk-assets/site-walk-core.js`: the storage block after `LSKEY`, plus the changes to `load()`, `save()`, `storageState()` and `goto()`. Also the start-up call to `ready()`, the link handler and the extra `beforeunload` check.
- `site-walk-assets/site-walk-office.js` and `site-walk-assets/site-walk-specpkg.js`: the room warnings.
- `site-walk.html`, `site-walk-office.html` and `site-walk-report.html`: draw after `ready()`.
- `site-walk-sw.js`: the release stamp.

No server route, table or `lib/` module changed.

## How it was checked

All checks were local and used made-up walks. The real site walk routes (`lib/site-walk-routes.js`) ran on a local Postgres, and the tests used Chromium on a desktop and on a phone-sized screen. The same browser address served the old pages and then the new ones, so the browser's stores carried over between them.

**The main test (28 checks, all passed):**
- On the old code, a 6 MB walk does not fit. Its name and note are lost and a blank walk is left. This is the problem being fixed.
- On the new code:
  - walks move across unchanged, and the old copy is freed;
  - an 8 MB walk saves and is still there after a reload;
  - the office page shows no room warning.
- A page closed mid-save: the quick copy is used.
- A walk under the old key is merged in, and the older copy of a walk does not win.
- An 8 MB save followed by tapping a link at once is kept, in five tries out of five.
- With the service worker and the server switched off:
  - the page opens;
  - a walk made with no signal is still there after a reload;
  - the walk is not on the server;
  - when the server is back, the walk is sent.
- No page errors.

**The update test.** A phone-sized browser ran the old release with its service worker. The new release went live, and on the next load the page was running the new code and its walk had moved across. No page errors.

**Old against new.** The same walks were shown by both copies on five pages: the queue, one walk's setup, the field list, one walk in the field, and the packet. Four pages read the same. On the queue, the only difference was the "On Agility" list, which comes from the server; one more walk had been sent there by the earlier run.

## Not tested

- Safari on an iPhone, and Android phones. Only Chromium ran here.
- Whether a real phone grants the request to keep the data. Headless Chromium answered no, which is normal for a site that is not installed.
- A real bad-signal connection. Switching the server off stood in for it.
- A page whose own script leaves straight after a big save without waiting. The tool's own page changes wait, but a browser may cut such a save off. One try kept the walk and an earlier run lost one, which is why links now wait.

## For Cayden

Cayden built the site walk. Tell him that walks now live in IndexedDB and that `load()` returns an empty store that nothing can save until `ready()` has finished. Any future copy of his files should keep the storage block and the `ready()` calls in the three pages, or it will go back to the 5 MB store.
