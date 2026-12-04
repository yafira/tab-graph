# tab graph

a zen / firefox extension that shows your open tabs as a graph, or as a list, and lets you manage them from there.

![tab graph: tabs grouped around the websites they're on](docs/graph.png)

## what it shows

- your window sits in the middle
- a website you have 2 or more tabs open on gets a round hub with its favicon, and its tabs as dots around it
- a website with a single tab gets its own small hub
- a dashed line joins a tab to the tab it was opened from
- the tab showing in its window has a ring, and sleeping tabs are hollow
- it updates as tabs open, close and move

switch to **list** in the header for the same tabs as rows, grouped by website, biggest groups first.

it's drawn like e-ink: **night** (the default) or **paper**, switched at the top right. turn on **pastel** to give each website its own soft colour.

## tags

right-click a tab and choose **tag…**, or hover it and press **t**. tick a tag on or off, or type a new one and press enter. right-click a website hub to tag all its tabs at once. or search for something and press **+ tag these** in the tags row to tag everything it found.

tagged tabs get a small square on the graph and show their tags in the list. the row of tags under the header filters to one tag, or to **untagged** to find what still needs sorting. search finds tags too: type `#zines`.

tags are saved by page address, so they come back after a restart, or when you reopen the page.

## tidying

the same row has a **tidy** part that only shows up when there's something to tidy:

- **duplicates**: the same page open more than once. pick it and press **close N extra copies**. it keeps the copy you're on, a pinned one, or the one you opened last
- **not opened in a week** and **in a month**: tabs you haven't looked at in a while. pick one and press **close these N**

both ask "sure?" first, and never close a pinned tab or the one you're on. on the graph, tabs you haven't opened in a week fade a little, and after a month they fade more. the list shows how long ago each one was opened.

by default it shows **loose tabs** only: the ones that aren't pinned, in essentials or in a folder, so the graph is just the tabs you're actually juggling. the header says how many it's hiding. switch to **all tabs** to see everything.

![the list view](docs/list.png)

## controls

- click a tab: go to it
- right-click a tab: reload, duplicate, pin, mute, move to a new window, copy link, put to sleep, close
- right-click a website hub (or a group in the list): reload, sleep, move or close all its tabs at once
- right-click empty space: new tab, reopen the last closed tab
- delete or backspace: close the tab under the pointer
- shift-click: close a tab
- `t` over a tab or website: edit its tags
- `/` to search, escape to clear. works in both views
- drag to move things around, scroll to zoom

## install

it isn't on addons.mozilla.org yet. to try it with your own tabs:

1. download or clone this repo
2. in zen or firefox, go to `about:debugging#/runtime/this-firefox`
3. click "load temporary add-on" and pick `manifest.json` from this folder
4. press **option+shift+g** (alt+shift+g on windows and linux) to open it. there's also a toolbar button, though zen sometimes hides it. you can change the shortcut in `about:addons`, under the gear menu, "manage extension shortcuts"

a temporary add-on goes away when the browser restarts. after changing the code, click "reload" next to it on the same page.

## testing

with the extension loaded, run through these with a handful of real tabs open:

- [ ] the graph shows every tab, and websites with 2 or more tabs get a hub
- [ ] open a link in a new tab: a dashed line joins it to the tab it came from
- [ ] click a tab: the browser switches to it
- [ ] right-click a tab and try each item, ending with close
- [ ] right-click a hub and close all its tabs, then right-click empty space and reopen one
- [ ] hover a tab and press delete
- [ ] switch to list, close a tab with ×, switch back
- [ ] press / and search for a site
- [ ] open a second window: it gets its own centre
- [ ] switch zen workspaces and check what shows up
- [ ] tag a tab, filter by that tag, then restart zen and check the tag is still there
- [ ] open the same page twice, pick duplicates, close the extra copy
- [ ] pick not opened in a week, press close, then press no
- [ ] try night, paper and pastel

if something breaks, click "inspect" next to tab graph on the `about:debugging` page and look at the console for errors.

for a fresh, empty browser that reloads the extension every time you save, run `npm install` once and then `npm start`. it opens zen from `/Applications/Zen.app`; if yours lives somewhere else, run `ZEN=/path/to/zen npm start`.

## publishing

1. `npm run lint` should show no errors
2. `npm run build` makes `web-ext-artifacts/tab_graph-0.1.0.zip`
3. upload that zip at https://addons.mozilla.org/developers/ and fill in the listing from [`docs/store-listing.md`](docs/store-listing.md)

to keep it for yourself without a public listing, choose "on your own" when uploading. mozilla signs it and gives you an `.xpi` that installs for good.

## what it can't do yet

- zen workspaces and folders: extensions can't see them, so it groups by window and website only. tabs in other workspaces may not show up
- chrome: it's firefox-only for now

## privacy

it asks for `tabs` (to read tab titles and addresses), `sessions` (to reopen closed tabs) and `storage` (to keep your tags). nothing is sent anywhere. it stores your tags, with the addresses they belong to, and which views you picked, all inside your browser.

## files

- `manifest.json` the extension's setup
- `icons/` the toolbar and store icons, made from `icon.svg`
- `package.json` scripts for running, checking and packaging it with web-ext
- `docs/store-listing.md` the text for addons.mozilla.org
- `background.js` the toolbar button
- `graph.html`, `graph.css`, `graph.js` the graph and list page
- `fonts/` departure mono by helena zhang, under the sil open font license (`fonts/OFL.txt`)
