# looseleaf

see your open tabs as a graph, then tidy them from there. an extension for firefox, zen and chrome.

![101 tabs drawn as a graph, gathered around the websites they're on](docs/graph.png)

- **see**: tabs gather around their websites, with lines from each tab to the one it was opened from
- **find**: search, tags, and views for unpinned tabs, pinned tabs and when you last opened things
- **tidy**: close duplicates and forgotten tabs, or put them away on a shelf for later. there's undo
- **private**: nothing leaves your browser

**get it**: the zen version is ready to [download](https://github.com/yafira/tab-graph/releases/latest), and [here's how to install it](#install-it-for-good). the firefox and chrome ones are waiting for their stores to review them.

[install it](#install) · [chrome](#chrome) · [zen workspaces](#zen-workspaces) · [controls](#controls)

## what it shows

- your window sits in the middle
- a website you have 2 or more tabs open on gets a round hub with its favicon, and its tabs as dots around it
- a website with a single tab gets its own small hub
- a dashed line joins a tab to the tab it was opened from. point at a tab and its whole trail lights up
- the tab showing in its window has a ring, and sleeping tabs are hollow
- it updates as tabs open, close and move

switch to **list** in the header for the same tabs as rows, grouped by website, biggest groups first. **library** turns those groups into cards, side by side, so you can see more of them at once. a big card shows its first few tabs until you press **more**, which opens it across the whole window with its tabs in columns. **show fewer** at the top puts it back. when there are only a few cards, they stretch to fill the window and show more. one on its own shows everything, in columns. websites with a single tab share a card at the end. **timeline** shows tabs by when you last opened them: today, yesterday, this week and so on. **shelf** is where tabs you put away wait.

under the header, one sentence says what you're looking at. press a boxed word to change it:

> show **unpinned** tabs in **this workspace** by **site** that are **not opened in a month**

change **site** to **tag** to gather tabs around your tags instead of websites. a tab with more than one tag also reaches to its other tags with a dotted line.

by default it shows **unpinned** tabs only, so the graph is just the ones you're actually juggling. change it to **pinned** for just your pinned tabs, essentials and zen folders, or **all** to see everything. the menu says how many there are of each.

![the same tabs as a list, grouped by website](docs/list.png)

it's drawn like e-ink, in **light** or **dark**. it follows your computer until you pick one at the top right. turn on **pastel** to give each website its own soft colour.

## tags

right-click a tab and choose **tag…**, or hover it and press **t**. tick a tag on or off, or type a new one and press enter. right-click a website hub to tag all its tabs at once. or search for something and press **tag these N** to tag everything it found.

tagged tabs get a small square on the graph and show their tags in the list. press **+ filter** to see one tag, or **untagged** to find what still needs sorting. search finds tags too: type `#zines`.

tags are saved by page address, so they come back after a restart, or when you reopen the page.

## tidying

**+ filter** also finds things to tidy, when there are any. it says so if you have duplicates:

- **duplicates**: the exact same address open more than once. pick it and press **close N extra copies**. it keeps the copy you're on, a pinned one, or the one you opened last
- **not opened in a week** and **not opened in a month**: tabs you haven't looked at in a while. pick one and press **close these N**

both ask "sure?" first, and never close a pinned tab or the one you're on. on the graph, tabs you haven't opened in a week fade a little, and after a month they fade more. the list shows how long ago each one was opened.

## undo

after you close tabs or put them away, a note at the bottom offers **undo** for ten seconds. it brings back all of them, however many there were.

if you close 5 or more at once, they're also kept on the shelf as **just closed**, so you can still get them back after the note is gone. the next big close takes their place. extra copies of a page aren't kept, and neither are tabs you just bookmarked.

## putting away

putting tabs away closes them onto the **shelf**, so you can open them again later. right-click a tab, a website or a trail and choose **put away**, or pick a filter and press **put away these N**. each shelf is named after what went on it, and putting more away under the same name adds to it.

on the shelf, click a tab to open it again (it comes off the shelf), **open all** to bring a whole shelf back (more than 10 open asleep, and load when you go to them), or **let go** to forget it. pinned tabs are never put away.

## pinned tabs into bookmarks

change **unpinned** to **pinned** and press **turn these N into bookmarks**. they go in your other bookmarks, in a **looseleaf** folder. in the zen build there's a folder for each workspace, and zen's folders stay folders inside it. essentials are left alone, and pages already bookmarked there aren't saved twice.

once they're saved you can close the pinned tabs or keep them. to do one workspace at a time, pick **this workspace** first.

## import and export

press **import / export** under the header. exporting saves whatever you're looking at, in the same sections, so change the sentence or search first if you only want some of it. you can **copy links**, or save a text file (`.md`), a bookmarks file any browser can open (`.html`), or a spreadsheet (`.csv`). tags come along.

importing reads any of those, bookmarks from another browser, a onetab list, or any text file with links in it. the links go on the **shelf**, named after the file, so nothing opens until you pick it.

## backup

your tags and shelf only live in this browser. on the shelf, press **save a backup** to keep them in a file, and **load a backup** to bring them back or move them to another browser. loading only adds, it never removes what's already there. both are in the right-click menu on empty space too.

## trails

a trail is a tab, the tab it was opened from, and every tab opened from those since. right-click any tab in one to **copy the trail** as a markdown list of links, indented the way it branched, or to tag it or put it away.

## sleeping

right-click empty space on the graph and turn on **sleep tabs after a week**. once an hour, tabs you haven't opened in a week are put to sleep: they stay where they are, but stop using memory until you click them. it skips pinned tabs, the tab you're on, and anything playing sound.

## sidebar

right-click empty space and choose **open in the sidebar** to keep looseleaf next to the page you're on. chrome calls it the **side panel**. in firefox it's also under view › sidebar. zen handles extension sidebars its own way, so it may not show up there.

## controls

- click a tab: go to it
- right-click a tab: reload, duplicate, pin, mute, move to a new window, copy link, put to sleep, tag, put away, close. tabs in a trail add copy, tag and put away for the whole trail
- right-click a website hub (or a group in the list): reload, sleep, tag, move, put away or close all its tabs at once
- right-click empty space: new tab, reopen the last closed tab, sleep tabs after a week, save or load a backup, open in the sidebar
- arrow keys: walk from tab to tab on the graph, or up and down a menu. enter picks it
- delete or backspace: close the tab under the pointer
- shift-click: close a tab
- `t` over a tab or website: edit its tags
- `/` to search, enter to go to the first match, escape to clear. on the graph, the first match has a square around it
- drag to move things around, scroll to zoom
- `0`, or double-click empty space: see the whole graph again

## install

it's waiting for review on addons.mozilla.org. until then, to try it with your own tabs:

1. download or clone this repo
2. in zen or firefox, go to `about:debugging#/runtime/this-firefox`
3. click "load temporary add-on" and pick `manifest.json` from this folder
4. press **option+shift+g** (alt+shift+g on windows and linux) to open it. there's also a toolbar button, though zen sometimes hides it. you can change the shortcut in `about:addons`, under the gear menu, "manage extension shortcuts"

a temporary add-on goes away when the browser restarts. your tags and shelf usually stay, but save a backup first to be safe.

## chrome

it's waiting for review in the chrome web store. until then, to try it with your own tabs:

1. download or clone this repo, then run `npm install` and `npm run build:chrome`
2. go to `chrome://extensions` and turn on **developer mode**, in the top right
3. click **load unpacked** and pick the `build/chrome` folder
4. press **option+shift+g** (alt+shift+g on windows and linux) to open it, or pin its button from the puzzle piece menu

it stays there after you quit, as long as you keep that folder. it needs chrome 121 or newer.

it does everything the regular firefox one does. chrome can't open a tab already asleep though, so when you open a big shelf or undo a big close, the tabs load a few at a time and then go to sleep.

## zen workspaces

zen doesn't let ordinary extensions see workspaces, so there's a second build that can. each workspace gets its own centre on the graph with its name, and essentials get one too. the sentence gets a choice of **this workspace** or **all workspaces**, and clicking a tab takes you to its workspace. in the list and the library, by **workspace** gives each one its own section, in the same order as zen's sidebar. undo puts tabs back in the workspace they came from, and so does the shelf. tabs in a locked workspace stay out of it until you unlock it.

there you can also arrange tabs by hand. drag one up or down, into a folder, or into another workspace, or press **option** (alt) and an arrow key. it moves the real tab, so zen's sidebar changes too. in the library, each workspace is a card and you can drag from one to another. dropping a tab beside a pinned one pins it, and beside an unpinned one unpins it. to move a whole website at once, right-click it and pick **move all to a workspace…**. essentials and split tabs stay where they are.

### install it for good

1. get `looseleaf_for_zen-1.1.0.zip` from [releases](https://github.com/yafira/tab-graph/releases), or make it with `npm install` and `npm run build:zen`
2. in `about:config`, set `extensions.experiments.enabled` to `true` and `xpinstall.signatures.required` to `false`. the first lets add-ons use zen's insides, and the second lets you install ones mozilla hasn't signed
3. in `about:addons`, open the gear menu, pick "install add-on from file" and choose the zip
4. set `xpinstall.signatures.required` back to `true`. while it's off, zen won't stop any unsigned add-on, so don't leave it that way. leave `extensions.experiments.enabled` on, looseleaf needs it
5. remove the regular looseleaf if you have it, so you don't have two

if zen ever switches it off, do steps 2 to 4 again. it doesn't update by itself, so get new versions from the same page. if you had it loaded as a temporary add-on, save a backup before you remove that one.

### try it until you quit

set `extensions.experiments.enabled` to `true` in `about:config`, then go to `about:debugging#/runtime/this-firefox`, click "load temporary add-on" and pick the zip.

### good to know

if the sentence doesn't mention workspaces, that's the regular build. in the zen one they show up once you have two or more.

it's a separate add-on with its own tags and shelf. to bring yours over, save a backup in the regular one and load it here.

to try it in a fresh, empty zen instead, run `npm run start:zen`.

it uses zen's own workspace code, which can change with any update. it was tested on zen 1.28b. addons.mozilla.org doesn't take add-ons like this, so only the regular build goes there.

## what it can't do yet

- zen workspaces: only the zen build can see them. the regular one shows the workspace you're in
- dragging tabs around only works in the zen build, in the list or library by workspace
- the shelf only knows the workspace of tabs you put away from the zen build. anything else opens in the one you're in
- private windows: it's switched off there, so nothing from them gets saved to your tags or shelf
- chrome tab groups: grouped tabs show up like any others, but you can't see or change their groups here

## privacy

it asks for `tabs` (to read tab titles and addresses), `sessions` (to reopen closed tabs and undo), `storage` (to keep your tags and shelf) and `alarms` (to check for sleepy tabs once an hour). the chrome one also asks for `sidePanel` (to open beside your pages). it asks for `bookmarks` only if you turn pinned tabs into bookmarks. nothing is sent anywhere. it stores your tags, your shelf (the titles and addresses of tabs you put away or import, and the last big batch you closed), and which views you picked, all inside your browser. a backup is only made when you ask for one. there's more in the [privacy policy](docs/privacy.md).

## files

- `manifest.json` the extension's setup
- `icons/` the toolbar and store icons, made from `icon.svg`
- `zen/` what the zen build adds: `spaces.js` reads workspaces, `schema.json` describes it, `build.mjs` puts it together in `build/zen`
- `chrome/` makes the chrome build: `build.mjs` copies the same files into `build/chrome`, with a manifest chrome understands
- `package.json` scripts for running, checking and packaging it with web-ext
- `docs/releasing.md` how to test it and publish it
- `docs/store-listing.md` the text for addons.mozilla.org, and `docs/chrome-listing.md` for the chrome web store
- `docs/privacy.md` the privacy policy
- `background.js` the toolbar button, and sleeping old tabs
- `graph.html`, `graph.css`, `graph.js` the page, with the graph, list, library, timeline and shelf. the sidebar uses it too
- `fonts/` departure mono by helena zhang, under the sil open font license (`fonts/OFL.txt`)

## license

[mit](LICENSE)
