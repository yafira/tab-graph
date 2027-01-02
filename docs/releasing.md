# testing and releasing

## testing

with the extension loaded, run through these with a handful of real tabs open:

- [ ] the graph shows every tab, and websites with 2 or more tabs get a hub
- [ ] open a link in a new tab: a dashed line joins it to the tab it came from
- [ ] click a tab: the browser switches to it
- [ ] right-click a tab and try each item, ending with close
- [ ] right-click a hub and close all its tabs, then right-click empty space and reopen one
- [ ] hover a tab and press delete
- [ ] switch to list, close a tab with ×, switch back
- [ ] pin a tab, change unpinned to pinned, then all
- [ ] pin a tab, turn it into a bookmark, close it, then undo
- [ ] press / and search for a site, then press enter
- [ ] zoom in, then press 0 to see the whole graph again
- [ ] open a second window: it gets its own centre
- [ ] in the zen build, click a tab in another workspace, then close one there and undo
- [ ] in the zen build, list by workspace: drag a tab to another spot, then to another workspace, and undo both
- [ ] tag a tab, filter by that tag, then restart zen and check the tag is still there
- [ ] open the same page twice, pick duplicates, close the extra copy
- [ ] pick not opened in a week, press close, then press no
- [ ] try light, dark and pastel
- [ ] change by site to by tag, then back
- [ ] point at a tab that was opened from another and check the trail lights up, then copy it and paste it somewhere
- [ ] close a whole website, then press undo
- [ ] close 5 or more tabs at once, wait for the note to go, then open them again from the shelf
- [ ] put a tab away, open the shelf, open it again
- [ ] put a website away, then let it go from the shelf
- [ ] save a backup, let a shelf go, then load the backup
- [ ] export a text file, a bookmarks file and a spreadsheet, then import each one
- [ ] open the timeline and check today and older tabs land in the right place
- [ ] press the arrow keys on the graph, then enter
- [ ] turn on sleep tabs after a week (it checks once an hour)
- [ ] open it in the sidebar
- [ ] in the chrome build, open it in the side panel, then open a shelf with more than 10 tabs and check they go to sleep

if something breaks, click "inspect" next to looseleaf on the `about:debugging` page and look at the console for errors.

for a fresh, empty browser that reloads the extension every time you save, run `npm install` once and then `npm start`. it opens zen from `/Applications/Zen.app`; if yours lives somewhere else, run `ZEN=/path/to/zen npm start`.

## publishing

1. `npm run lint` should show no errors
2. `npm run build` makes `web-ext-artifacts/looseleaf_tab_graph-1.0.1.zip`
3. upload that zip at https://addons.mozilla.org/developers/ and fill in the listing from [`store-listing.md`](store-listing.md)

### the zen build

addons.mozilla.org doesn't take it, so it goes on github.

1. `npm run build:zen` makes `web-ext-artifacts/looseleaf_for_zen-1.0.1.zip`
2. push everything, then go to https://github.com/yafira/tab-graph/releases/new
3. make a new tag, `v1.0.1`, and call the release "looseleaf 1.0.1"
4. attach the zip, and link to the install steps in the [readme](../README.md#zen-workspaces)
5. publish it, then install it from there once to check it works

### the chrome build

1. `npm run build:chrome` makes `web-ext-artifacts/looseleaf_for_chrome-1.0.1.zip`
2. to test it first, load `build/chrome` from `chrome://extensions`
3. upload the zip at https://chrome.google.com/webstore/devconsole and fill in the listing from [`chrome-listing.md`](chrome-listing.md)

for the next version, change the number in `manifest.json` and `package.json`, and in the zip names here and in the readme.

### just for you

to keep it for yourself without a public listing, choose "on your own" when uploading. mozilla signs it and gives you an `.xpi` that installs for good.
