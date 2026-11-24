# tab graph

a zen / firefox extension that shows your open tabs as a graph, or as a list, and lets you manage them from there.

![tab graph: tabs grouped around the websites they're on](docs/graph.png)

## what it shows

- your window sits in the middle
- a website you have 2 or more tabs open on gets a ringed hub, with its tabs as dots around it
- a website with a single tab gets its own small hub
- a pink line joins a tab to the tab it was opened from
- the tab showing in its window has a pink ring, and sleeping tabs are hollow
- it updates as tabs open, close and move

switch to **list** in the header for the same tabs as rows, grouped by website, biggest groups first.

![the list view](docs/list.png)

## controls

- click a tab: go to it
- right-click a tab: reload, duplicate, pin, mute, move to a new window, copy link, put to sleep, close
- right-click a website hub (or a group in the list): reload, sleep, move or close all its tabs at once
- right-click empty space: new tab, reopen the last closed tab
- delete or backspace: close the tab under the pointer
- shift-click: close a tab
- `/` to search, escape to clear. works in both views
- drag to move things around, scroll to zoom

## install

it isn't on addons.mozilla.org yet. to try it:

1. download or clone this repo
2. in zen or firefox, go to `about:debugging#/runtime/this-firefox`
3. click "load temporary add-on" and pick `manifest.json` from this folder
4. click the tab graph button in the toolbar (it may be tucked under the extensions menu)

a temporary add-on goes away when the browser restarts.

## what it can't do yet

- zen workspaces and folders: extensions can't see them, so it groups by window and website only. tabs in other workspaces may not show up
- chrome: it's firefox-only for now

## privacy

it asks for `tabs` (to read tab titles and addresses) and `sessions` (to reopen closed tabs). nothing is sent anywhere, and it stores only which view you picked.

## files

- `manifest.json` the extension's setup
- `background.js` the toolbar button
- `graph.html`, `graph.css`, `graph.js` the graph and list page
- `fonts/` departure mono by helena zhang, under the sil open font license (`fonts/OFL.txt`)
