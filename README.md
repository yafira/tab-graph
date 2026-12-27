# tab graph

a zen / firefox extension that shows your open tabs as a graph, or as a list, and lets you manage them from there.

![tab graph: tabs grouped around the websites they're on](docs/graph.png)

## what it shows

- your window sits in the middle
- a website you have 2 or more tabs open on gets a round hub with its favicon, and its tabs as dots around it
- a website with a single tab gets its own small hub
- a dashed line joins a tab to the tab it was opened from. point at a tab and its whole trail lights up
- the tab showing in its window has a ring, and sleeping tabs are hollow
- it updates as tabs open, close and move

switch to **list** in the header for the same tabs as rows, grouped by website, biggest groups first. **timeline** shows them by when you last opened them: today, yesterday, this week and so on. **shelf** is where tabs you put away wait.

switch **by site** to **by tag** to gather tabs around your tags instead of websites. a tab with more than one tag also reaches to its other tags with a dotted line.

by default it shows **loose tabs** only: the ones that aren't pinned, in essentials or in a folder, so the graph is just the tabs you're actually juggling. the header says how many it's hiding. switch to **pinned** for just your pinned tabs, essentials and zen folders, or **all tabs** to see everything.

![the list view](docs/list.png)


it's drawn like e-ink, in **light** or **dark**. it follows your computer until you pick one at the top right. turn on **pastel** to give each website its own soft colour.

## tags

right-click a tab and choose **tag…**, or hover it and press **t**. tick a tag on or off, or type a new one and press enter. right-click a website hub to tag all its tabs at once. or search for something and press **+ tag these** in the tags row to tag everything it found.

tagged tabs get a small square on the graph and show their tags in the list. the row of tags under the header filters to one tag, or to **untagged** to find what still needs sorting. search finds tags too: type `#zines`.

tags are saved by page address, so they come back after a restart, or when you reopen the page.

## tidying

the same row has a **tidy** part that only shows up when there's something to tidy:

- **duplicates**: the exact same address open more than once. pick it and press **close N extra copies**. it keeps the copy you're on, a pinned one, or the one you opened last
- **not opened in a week** and **in a month**: tabs you haven't looked at in a while. pick one and press **close these N**

both ask "sure?" first, and never close a pinned tab or the one you're on. on the graph, tabs you haven't opened in a week fade a little, and after a month they fade more. the list shows how long ago each one was opened.

## undo

after you close tabs or put them away, a note at the bottom offers **undo** for ten seconds. it brings back all of them, however many there were.

## putting away

putting tabs away closes them onto the **shelf**, so you can open them again later. right-click a tab, a website or a trail and choose **put away**, or pick a tag or a tidy filter and press **put away these N**. each shelf is named after what went on it, and putting more away under the same name adds to it.

on the shelf, click a tab to open it again (it comes off the shelf), **open all** to bring a whole shelf back, or **let go** to forget it. pinned tabs are never put away.

## backup

your tags and shelf only live in this browser. on the shelf, press **save a backup** to keep them in a file, and **load a backup** to bring them back or move them to another browser. loading only adds, it never removes what's already there. both are in the right-click menu on empty space too.

## trails

a trail is a tab, the tab it was opened from, and every tab opened from those since. right-click any tab in one to **copy the trail** as a markdown list of links, indented the way it branched, or to tag it or put it away.

## sleeping

right-click empty space on the graph and turn on **sleep tabs after a week**. once an hour, tabs you haven't opened in a week are put to sleep: they stay where they are, but stop using memory until you click them. it skips pinned tabs, the tab you're on, and anything playing sound.

## sidebar

right-click empty space and choose **open in the sidebar** to keep tab graph next to the page you're on. in firefox it's also under view › sidebar. zen handles extension sidebars its own way, so it may not show up there.

## controls

- click a tab: go to it
- right-click a tab: reload, duplicate, pin, mute, move to a new window, copy link, put to sleep, tag, put away, close. tabs in a trail add copy, tag and put away for the whole trail
- right-click a website hub (or a group in the list): reload, sleep, tag, move, put away or close all its tabs at once
- right-click empty space: new tab, reopen the last closed tab, sleep tabs after a week, save or load a backup, open in the sidebar
- arrow keys: walk from tab to tab on the graph. enter goes to it
- delete or backspace: close the tab under the pointer
- shift-click: close a tab
- `t` over a tab or website: edit its tags
- `/` to search, enter to go to the first match, escape to clear. on the graph, the first match has a square around it
- drag to move things around, scroll to zoom
- `0`, or double-click empty space: see the whole graph again

## install

it isn't on addons.mozilla.org yet. to try it with your own tabs:

1. download or clone this repo
2. in zen or firefox, go to `about:debugging#/runtime/this-firefox`
3. click "load temporary add-on" and pick `manifest.json` from this folder
4. press **option+shift+g** (alt+shift+g on windows and linux) to open it. there's also a toolbar button, though zen sometimes hides it. you can change the shortcut in `about:addons`, under the gear menu, "manage extension shortcuts"

a temporary add-on goes away when the browser restarts. after changing the code, click "reload" next to it on the same page.

## zen workspaces

zen doesn't let ordinary extensions see workspaces, so there's a second build that can. each workspace gets its own centre on the graph with its name, and essentials get one too. **this workspace** and **all workspaces** switch what's shown, and clicking a tab takes you to its workspace. undo puts tabs back in the workspace they came from. tabs in a locked workspace stay out of it until you unlock it.

1. run `npm run build:zen`
2. in `about:config`, set `extensions.experiments.enabled` to `true`. it lets add-ons that aren't in the store use zen's insides, so only load ones you trust
3. go to `about:debugging#/runtime/this-firefox`, click "load temporary add-on" and pick `manifest.json` from `build/zen`
4. remove the regular tab graph there if it's loaded, so you don't have two

it's a separate add-on with its own tags and shelf. to bring yours over, save a backup in the regular one and load it here.

to try it in a fresh, empty zen instead, run `npm run start:zen`.

it uses zen's own workspace code, which can change with any update. it was tested on zen 1.28b. addons.mozilla.org doesn't take add-ons like this, so only the regular build goes there.

## testing

with the extension loaded, run through these with a handful of real tabs open:

- [ ] the graph shows every tab, and websites with 2 or more tabs get a hub
- [ ] open a link in a new tab: a dashed line joins it to the tab it came from
- [ ] click a tab: the browser switches to it
- [ ] right-click a tab and try each item, ending with close
- [ ] right-click a hub and close all its tabs, then right-click empty space and reopen one
- [ ] hover a tab and press delete
- [ ] switch to list, close a tab with ×, switch back
- [ ] pin a tab, switch to pinned, then all tabs
- [ ] press / and search for a site, then press enter
- [ ] zoom in, then press 0 to see the whole graph again
- [ ] open a second window: it gets its own centre
- [ ] in the zen build, click a tab in another workspace, then close one there and undo
- [ ] tag a tab, filter by that tag, then restart zen and check the tag is still there
- [ ] open the same page twice, pick duplicates, close the extra copy
- [ ] pick not opened in a week, press close, then press no
- [ ] try light, dark and pastel
- [ ] switch to by tag, then back to by site
- [ ] point at a tab that was opened from another and check the trail lights up, then copy it and paste it somewhere
- [ ] close a whole website, then press undo
- [ ] put a tab away, open the shelf, open it again
- [ ] put a website away, then let it go from the shelf
- [ ] save a backup, let a shelf go, then load the backup
- [ ] open the timeline and check today and older tabs land in the right place
- [ ] press the arrow keys on the graph, then enter
- [ ] turn on sleep tabs after a week (it checks once an hour)
- [ ] open it in the sidebar

if something breaks, click "inspect" next to tab graph on the `about:debugging` page and look at the console for errors.

for a fresh, empty browser that reloads the extension every time you save, run `npm install` once and then `npm start`. it opens zen from `/Applications/Zen.app`; if yours lives somewhere else, run `ZEN=/path/to/zen npm start`.

## publishing

1. `npm run lint` should show no errors
2. `npm run build` makes `web-ext-artifacts/tab_graph-0.1.0.zip`
3. upload that zip at https://addons.mozilla.org/developers/ and fill in the listing from [`docs/store-listing.md`](docs/store-listing.md)

to keep it for yourself without a public listing, choose "on your own" when uploading. mozilla signs it and gives you an `.xpi` that installs for good.

## what it can't do yet

- zen workspaces: only the zen build can see them. the regular one shows the workspace you're in
- putting tabs away doesn't remember their workspace. opening one from the shelf puts it in the one you're in
- private windows: it's switched off there, so nothing from them gets saved to your tags or shelf
- chrome: it's firefox-only for now

## privacy

it asks for `tabs` (to read tab titles and addresses), `sessions` (to reopen closed tabs and undo), `storage` (to keep your tags and shelf) and `alarms` (to check for sleepy tabs once an hour). nothing is sent anywhere. it stores your tags, your shelf (the titles and addresses of tabs you put away), and which views you picked, all inside your browser. a backup is only made when you ask for one.

## files

- `manifest.json` the extension's setup
- `icons/` the toolbar and store icons, made from `icon.svg`
- `zen/` what the zen build adds: `spaces.js` reads workspaces, `schema.json` describes it, `build.mjs` puts it together in `build/zen`
- `package.json` scripts for running, checking and packaging it with web-ext
- `docs/store-listing.md` the text for addons.mozilla.org
- `background.js` the toolbar button, and sleeping old tabs
- `graph.html`, `graph.css`, `graph.js` the page, with the graph, list, timeline and shelf. the sidebar uses it too
- `fonts/` departure mono by helena zhang, under the sil open font license (`fonts/OFL.txt`)
