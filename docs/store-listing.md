# addons.mozilla.org listing

copy these into the form at https://addons.mozilla.org/developers/ when submitting `web-ext-artifacts/looseleaf_tab_graph-1.0.0.zip`.

## name

looseleaf: tab graph

## summary (250 characters max)

see your open tabs as a graph or a list, grouped by website, with lines showing which tab opened which. switch to, close, pin, mute, sleep or move tabs right from the graph.

## description

looseleaf turns your open tabs into a graph.

your window sits in the middle. every website you have a few tabs open on becomes a hub, with its tabs gathered around it, and a dashed line joins each tab to the tab it was opened from, so a trail of research shows up as a branch.

**it's also a place to tidy up**

- click a tab to go to it
- right-click a tab to reload, duplicate, pin, mute, move it to a new window, copy its link, put it to sleep or close it
- right-click a website to do any of that to all its tabs at once
- undo after closing tabs or putting them away. big batches you close are kept on the shelf too
- reopen the last tab you closed
- press / to search, and enter to go to the first match
- tag tabs, then filter to one tag, or to the untagged ones still waiting to be sorted
- see just your unpinned tabs, just your pinned ones, or everything
- find duplicate tabs and close the extra copies
- find tabs you haven't opened in a week or a month, and close them in one go
- put tabs away on a shelf to open again later
- turn pinned tabs into bookmarks, then close them if you like
- export your tabs as links, bookmarks or a spreadsheet, and import links from a file
- save your tags and shelf to a file, and load them back
- put tabs you haven't opened in a week to sleep, automatically
- point at a tab to light up the trail it came from, and copy that trail as a list of links

prefer rows? switch to the list for the same tabs grouped by website, or the timeline to see them by when you last opened them. gather them by tag instead of website, use the arrow keys to walk the graph, or keep it open in the sidebar.

it's drawn like e-ink, in light or dark, with an optional pastel mode that gives every website its own soft colour.

**works in firefox and zen.** in zen, extensions from this store can only see the workspace you're in, so looseleaf shows that one. there's a separate build for zen that sees all your workspaces and lets you drag tabs between them. you'll find it on the homepage.

**private.** it reads tab titles and addresses to draw the graph, keeps your tags and shelf in your browser, and nothing leaves it.

**what it asks for, and why**

- access browser tabs: to read their titles and addresses, and to switch to, move and close them
- access recently closed tabs: for undo and reopening the last tab you closed
- read and modify bookmarks: only asked the first time you turn pinned tabs into bookmarks. you can say no and everything else still works

## categories

tabs

## platforms

desktop only (windows, macos, linux). leave android unticked

## support

- support site: https://github.com/yafira/tab-graph/issues
- homepage: https://github.com/yafira/tab-graph
- support email: (your choice)

## privacy policy

not needed. it doesn't collect or send any data

## license

mit

## screenshots

all 1.6:1, which the store asks for. in this order, with these captions:

1. `docs/graph.png`: your open tabs as a graph
2. `docs/list.png`: the same tabs as a list
3. `docs/pastel.png`: light, with a pastel colour for each website
4. `docs/timeline.png`: tabs by when you last opened them
5. `docs/shelf.png`: tabs you put away for later

## notes for the reviewer

no build step and no minified code. the extension is the files in this repo as written. departure mono is bundled under the sil open font license (fonts/OFL.txt).
