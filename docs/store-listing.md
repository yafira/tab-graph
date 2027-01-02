# addons.mozilla.org listing

copy these into the form at https://addons.mozilla.org/developers/ when submitting `web-ext-artifacts/looseleaf_tab_graph-1.0.1.zip`.

## name

looseleaf: tab graph

## summary (250 characters max)

See all your open tabs as a graph, list or timeline. Find duplicates and forgotten tabs, tag them, put them away for later, turn pinned tabs into bookmarks, and import or export links. Undo brings tabs back. No account, nothing leaves your browser.

## description

See every tab you have open as a graph, so you can tell what's there, find what you need and clear out the rest. It's for anyone with too many tabs and a reason for keeping most of them.

Your window sits in the middle. Every website with two or more tabs becomes a hub, with its tabs gathered around it. A dashed line joins each tab to the one it was opened from, so an evening of research shows up as a branch you can follow back to where it started.

**Five ways to look at your tabs**

- **Graph**: websites as hubs, tabs as dots, and lines for which tab opened which
- **List**: the same tabs as rows, grouped by website or by tag
- **Library**: the same groups as cards, side by side
- **Timeline**: tabs by when you last opened them, from today back to longer ago
- **Shelf**: tabs you put away to open again later

One sentence at the top says what you're looking at, like "show unpinned tabs by site". Press a word to change it.

**Find things**

- Press / to search titles, addresses and tags, then Enter to go to the first match
- Tag tabs, and filter to one tag or to the ones you haven't tagged yet
- See only your unpinned tabs, only your pinned ones, or everything
- Point at a tab to light up the trail it came from, and copy that trail as a list of links

**Tidy up**

- Find duplicate tabs and close the extra copies
- Find tabs you haven't opened in a week or a month
- Right-click a tab to reload, duplicate, pin, mute, tag, move, put to sleep, put away or close it
- Right-click a website to reload, tag, move, put to sleep, put away or close all its tabs at once
- Put tabs you haven't opened in a week to sleep automatically, to free up memory. This is off until you turn it on

**Keep what matters**

- Put tabs away on the shelf, by website, tag or trail, and open them one at a time or all together
- Turn pinned tabs into bookmarks. It checks they're saved before it offers to close anything
- Export your tabs as links, a text file, a bookmarks file or a spreadsheet
- Import links from a file, including bookmarks from another browser. They go on the shelf, so nothing opens until you pick it
- Save a backup of your tags and shelf, and load it in another browser

**Hard to lose things**

Undo brings back the tabs you just closed, however many there were. If you close 5 or more at once, they're kept on the shelf too, in case you change your mind later. Closing duplicates and forgotten tabs asks first, and never closes a pinned tab or the one you're on.

**Easy on the eyes**

It's drawn like e-ink, in light or dark, with an optional pastel mode that gives every website its own soft colour. You can walk the graph with the arrow keys, open it with Alt+Shift+G (Option+Shift+G on a Mac), or keep it in the sidebar.

**Private**

No account, no tracking and no ads. It reads tab titles and addresses to draw the graph, keeps your tags and shelf in your browser, and never sends them anywhere. It's switched off in private windows. It's open source, so you can read all of it.

**What it asks for, and why**

- **Access browser tabs**: to read their titles and addresses, and to switch to, move and close them
- **Access recently closed tabs**: for undo, and for reopening the last tab you closed
- **Read and modify bookmarks**: only asked the first time you turn pinned tabs into bookmarks. You can say no and everything else still works

**Using Zen?**

This version works in Zen, but it only sees the workspace you're in. There's a separate build that sees all your workspaces and lets you drag tabs between them. You'll find it on the homepage.

Made by electrocute lab. Found a bug or have an idea? Write to hello@electrocutelab.com or open an issue on GitHub.

## categories

tabs

## platforms

desktop only (windows, macos, linux). leave android unticked

## support

- support site: https://github.com/yafira/tab-graph/issues
- homepage: https://github.com/yafira/tab-graph
- support email: hello@electrocutelab.com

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
