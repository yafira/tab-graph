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
          const space = el.getAttribute('zen-workspace-id')
          if (zen && !essential && space && isLocked(zen, space)) continue
          const tab = extension.tabManager.convert(el)
          tab.space = essential ? 'essentials' : known.has(space) ? space : null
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
          for (const id of tabIds) {
            const el = tabTracker.getTab(id, null)
            if (!el || el.closing) continue
            el.documentGlobal.gBrowser.removeTab(el, { animate: false, closeWindowWithLastTab: false })
            // a page can ask to stay open
            if (el.closing || !el.isConnected) closed.push(id)
          }
          return closed
        },

        // put a tab in a workspace, for undo. says whether it's there now
        async moveTo(tabId, spaceId) {
          const el = tabTracker.getTab(tabId)
          const win = windowTracker.getWindow(extension.tabManager.convert(el).windowId, context)
          const zen = zenOf(win)
          if (!zen || !zen.getWorkspaceFromId(spaceId) || el.hasAttribute('zen-essential')) return false
          if (el.getAttribute('zen-workspace-id') !== spaceId) zen.moveTabToWorkspace(el, spaceId)
          return el.getAttribute('zen-workspace-id') === spaceId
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
