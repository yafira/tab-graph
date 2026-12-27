// the zen build's window into workspaces. extensions can't normally see them, so this runs
// inside the browser and hands looseleaf just what it needs: which workspaces there are,
// which tab is in which, and a way to go to a tab or put one back where it was

const { ExtensionParent } = ChromeUtils.importESModule('resource://gre/modules/ExtensionParent.sys.mjs')
const { setTimeout: wait } = ChromeUtils.importESModule('resource://gre/modules/Timer.sys.mjs')

this.zenSpaces = class extends ExtensionAPI {
  getAPI(context) {
    const { extension } = context
    const { windowTracker, tabTracker } = ExtensionParent.apiManager.global

    const zenOf = (win) => (win.gZenWorkspaces && win.gZenWorkspaces.workspaceEnabled ? win.gZenWorkspaces : null)
    // sleeping tabs aren't labelled with their workspace until they're first shown, so look where they sit
    const spaceIdOf = (el) => {
      const box = el.closest('zen-workspace')
      return el.getAttribute('zen-workspace-id') || (box && box.id) || null
    }
    const isLocked = (zen, id) => !!(zen.isSpaceLocked && zen.isSpaceLocked(id))

    // the window looseleaf is in comes first
    function windows() {
      const mine = context.currentWindow || windowTracker.topWindow
      return [...windowTracker.browserWindows()]
        .filter((win) => context.canAccessWindow(win))
        .sort((a, b) => (b === mine) - (a === mine))
    }

    function read() {
      const spaces = new Map()
      const locked = new Set()
      const found = new Map()
      let here = null
      windows().forEach((win, i) => {
        const zen = zenOf(win)
        const known = new Set()
        for (const s of zen ? zen.getWorkspaces() : []) {
          // a locked workspace keeps its name and tabs to itself
          if (isLocked(zen, s.uuid)) { locked.add(s.uuid); continue }
          known.add(s.uuid)
          if (!spaces.has(s.uuid)) spaces.set(s.uuid, { id: s.uuid, name: s.name || 'workspace' })
        }
        if (i === 0 && zen) here = zen.activeWorkspace
        for (const el of zen ? zen.allStoredTabs : win.gBrowser.tabs) {
          if (el.closing || !extension.tabManager.canAccessTab(el)) continue
          const essential = el.hasAttribute('zen-essential')
          const space = spaceIdOf(el)
          if (zen && !essential && space && isLocked(zen, space)) continue
          const tab = extension.tabManager.convert(el)
          tab.space = essential ? 'essentials' : known.has(space) ? space : null
          // the folders it's in, outermost first
          const folders = []
          for (let f = el.parentElement && el.parentElement.closest('zen-folder'); f; f = f.parentElement && f.parentElement.closest('zen-folder')) folders.unshift(f)
          if (folders.length) {
            tab.folders = folders.map((f) => f.label || 'folder')
            tab.folderId = folders[folders.length - 1].id
          }
          // zen mirrors a tab into every window, with a blank or sleeping stand-in where it isn't
          // showing. it's one tab, so it's listed once, and the real one wins
          const real = (tab.url === 'about:blank' ? 0 : 2) + (tab.discarded ? 0 : 1)
          const key = el.id || 'tab' + tab.id
          if (!found.has(key) || found.get(key).real < real) found.set(key, { tab, real })
        }
      })
      return { spaces: [...spaces.values()], locked: [...locked], here, tabs: [...found.values()].map((x) => x.tab) }
    }

    return {
      zenSpaces: {
        async read() {
          return read()
        },

        // switch to the tab's workspace, then to the tab
        async goTo(tabId) {
          const el = tabTracker.getTab(tabId)
          const win = windowTracker.getWindow(extension.tabManager.convert(el).windowId, context)
          const zen = zenOf(win)
          if (zen) {
            for (let i = 0; i < 40 && zen.isChangingWorkspace; i++) await new Promise((r) => wait(r, 50))
            await zen.switchTabIfNeeded(el)
          } else {
            win.gBrowser.selectedTab = el
          }
          win.focus()
        },

        // close tabs one by one. zen checks a group of tabs against the workspace on screen, and
        // with some settings a match closes the whole window. returns the ones that closed
        async close(tabIds) {
          const closed = []
          let n = 0
          for (const id of tabIds) {
            // let the browser breathe when there are hundreds
            if (++n % 20 === 0) await new Promise((r) => wait(r, 0))
            const el = tabTracker.getTab(id, null)
            if (!el || el.closing) continue
            el.documentGlobal.gBrowser.removeTab(el, { animate: false, closeWindowWithLastTab: false })
            // a page can ask to stay open
            if (el.closing || !el.isConnected) closed.push(id)
          }
          return closed
        },

        // put a tab in a workspace, and in its folder if it had one, for undo. says whether it's there now
        async moveTo(tabId, spaceId, folderId) {
          const el = tabTracker.getTab(tabId)
          const win = windowTracker.getWindow(extension.tabManager.convert(el).windowId, context)
          const zen = zenOf(win)
          if (!zen || !zen.getWorkspaceFromId(spaceId) || el.hasAttribute('zen-essential')) return false
          // even if its label already says so: pinning puts a tab in whichever workspace is open.
          // zen skips it if it's already in place
          zen.moveTabToWorkspace(el, spaceId)
          const folder = folderId && win.document.getElementById(folderId)
          if (folder && folder.isZenFolder && el.pinned && !folder.contains(el)) folder.addTabs([el])
          return spaceIdOf(el) === spaceId
        },

        // move a tab by hand. spot says where: next to another tab (near and after), which puts it in
        // the same folder and pins or unpins it to match, or just a workspace. undo passes back what
        // this returned last time. returns where the tab was, or null if it didn't move
        async place(tabId, spot) {
          const el = tabTracker.getTab(tabId)
          const win = windowTracker.getWindow(extension.tabManager.convert(el).windowId, context)
          const zen = zenOf(win)
          const fixed = (t) => t.hasAttribute('zen-essential') || t.hasAttribute('zen-glance-tab') || (t.group && t.group.hasAttribute('split-view-group'))
          if (!zen || fixed(el) || el.closing) return null
          let next = null, prev = null, folder = null
          let { space, pinned } = spot
          if (spot.near != null) {
            // the other tab might be the copy in another window, so find it in this one
            const other = tabTracker.getTab(spot.near)
            const beside = other.ownerDocument === win.document ? other : other.id && win.document.getElementById(other.id)
            if (!beside || beside === el || fixed(beside)) return null
            if (spot.after) prev = beside
            else next = beside
            space = spaceIdOf(beside)
            pinned = beside.pinned
          } else {
            const find = (id) => id && win.document.getElementById(id)
            next = find(spot.nextId)
            prev = find(spot.prevId)
            folder = find(spot.folderId)
          }
          if (pinned == null) pinned = el.pinned
          if (!zen.getWorkspaceFromId(space) || isLocked(zen, space)) return null

          const inFolder = el.parentElement.closest('zen-folder')
          const was = { space: spaceIdOf(el), pinned: el.pinned }
          if (inFolder) was.folderId = inFolder.id
          if (el.nextElementSibling && el.nextElementSibling.id) was.nextId = el.nextElementSibling.id
          if (el.previousElementSibling && el.previousElementSibling.id) was.prevId = el.previousElementSibling.id

          const { gBrowser } = win
          if (pinned !== el.pinned) pinned ? gBrowser.pinTab(el) : gBrowser.unpinTab(el)
          zen.moveTabToWorkspace(el, space)
          // only next to something that's still where we expect it
          const strip = zen.workspaceElement(space)
          const box = strip && (pinned ? strip.pinnedTabsContainer : strip.tabsContainer)
          const good = (x) => x && x !== el && x.isConnected && box && box.contains(x)
          const move = (fn) => gBrowser.zenHandleTabMove(el, () => {
            el.setAttribute('zen-workspace-id', space)
            fn()
          })
          if (good(next)) move(() => next.before(el))
          else if (good(prev)) move(() => prev.after(el))
          else if (good(folder) && folder.isZenFolder) folder.addTabs([el])
          // the tab on screen takes its window along, like it does when zen moves it
          if (el.selected && zen.activeWorkspace !== space) await zen.changeWorkspace(zen.getWorkspaceFromId(space))
          return spaceIdOf(el) === space ? was : null
        },

        // workspaces switched, renamed, added, removed, locked or unlocked
        onChanged: new ExtensionCommon.EventManager({
          context,
          name: 'zenSpaces.onChanged',
          register: (fire) => {
            const types = ['ZenWorkspacesUIUpdate', 'ZenWorkspaceDataChanged', 'ZenSpaceLockChanged']
            const tell = () => fire.async()
            for (const type of types) windowTracker.addListener(type, tell)
            return () => { for (const type of types) windowTracker.removeListener(type, tell) }
          }
        }).api()
      }
    }
  }
}
