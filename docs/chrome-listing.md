# chrome web store listing

copy these into https://chrome.google.com/webstore/devconsole when submitting `web-ext-artifacts/looseleaf_for_chrome-1.0.1.zip`. the name and summary come from the zip.

## description

the store shows plain text, so there's no bold here.

See every tab you have open as a graph, so you can tell what's there, find what you need and clear out the rest. It's for anyone with too many tabs and a reason for keeping most of them.

Your window sits in the middle. Every website with two or more tabs becomes a hub, with its tabs gathered around it. A dashed line joins each tab to the one it was opened from, so an evening of research shows up as a branch you can follow back to where it started.

Five ways to look at your tabs

- Graph: websites as hubs, tabs as dots, and lines for which tab opened which
- List: the same tabs as rows, grouped by website or by tag
- Library: the same groups as cards, side by side
- Timeline: tabs by when you last opened them, from today back to longer ago
- Shelf: tabs you put away to open again later

One sentence at the top says what you're looking at, like "show unpinned tabs by site". Press a word to change it.

Find things

- Press / to search titles, addresses and tags, then Enter to go to the first match
- Tag tabs, and filter to one tag or to the ones you haven't tagged yet
- See only your unpinned tabs, only your pinned ones, or everything
- Point at a tab to light up the trail it came from, and copy that trail as a list of links

Tidy up

- Find duplicate tabs and close the extra copies
- Find tabs you haven't opened in a week or a month
- Right-click a tab to reload, duplicate, pin, mute, tag, move, put to sleep, put away or close it
- Right-click a website to reload, tag, move, put to sleep, put away or close all its tabs at once
- Put tabs you haven't opened in a week to sleep automatically, to free up memory. This is off until you turn it on

Keep what matters

- Put tabs away on the shelf, by website, tag or trail, and open them one at a time or all together
- Turn pinned tabs into bookmarks. It checks they're saved before it offers to close anything
- Export your tabs as links, a text file, a bookmarks file or a spreadsheet
- Import links from a file, including bookmarks from another browser. They go on the shelf, so nothing opens until you pick it
- Save a backup of your tags and shelf, and load it in another browser

Hard to lose things

Undo brings back the tabs you just closed, however many there were. If you close 5 or more at once, they're kept on the shelf too, in case you change your mind later. Closing duplicates and forgotten tabs asks first, and never closes a pinned tab or the one you're on.

Easy on the eyes

It's drawn like e-ink, in light or dark, with an optional pastel mode that gives every website its own soft colour. You can walk the graph with the arrow keys, open it with Alt+Shift+G (Option+Shift+G on a Mac), or keep it in the side panel.

Private

No account, no tracking and no ads. It reads tab titles and addresses to draw the graph, keeps your tags and shelf in your browser, and never sends them anywhere. It's switched off in incognito. It's open source, so you can read all of it.

What it asks for, and why

- Browsing history: this is how Chrome describes seeing your open and recently closed tabs. It's used to draw the graph, and for undo
- Bookmarks: only asked the first time you turn pinned tabs into bookmarks. You can say no and everything else still works

Also on Firefox

There's a Firefox version too, and one for Zen that sees all your workspaces. You'll find both on the homepage.

Made by electrocute lab. Found a bug or have an idea? Write to hello@electrocutelab.com or open an issue on GitHub.

## category

workflow & planning

## language

english

## images

- store icon: `icons/icon-128.png`
- screenshots: `graph`, `list`, `pastel`, `timeline` and `shelf` from this folder, made 1280 by 800

## links

- homepage: https://github.com/yafira/tab-graph
- support: https://github.com/yafira/tab-graph/issues

## privacy

### single purpose

See, find and organize your open browser tabs.

### why it needs each permission

- **tabs**: Reads the titles and addresses of open tabs to draw them as a graph, list and timeline, and switches to, moves, pins, closes or sleeps the tabs the user picks.
- **sessions**: Brings back tabs the user just closed when they press undo, with their history.
- **storage**: Keeps the user's tags, shelf and settings in their own browser.
- **alarms**: Checks once an hour for tabs to put to sleep, if the user turned that on.
- **sidePanel**: Opens looseleaf beside the page when the user picks "open in the side panel".
- **bookmarks** (optional): Asked for only when the user chooses to turn pinned tabs into bookmarks. Creates the bookmarks and checks they were saved.

### remote code

no, it doesn't use any

### data usage

tick **web history**, since it reads the addresses and titles of tabs. it all stays in the browser, but the store counts that too. leave the rest unticked, then tick all three statements at the bottom.

### privacy policy

https://github.com/yafira/tab-graph/blob/main/docs/privacy.md
