// the toolbar button opens the graph, or jumps to it if it's already open
const api = typeof browser !== 'undefined' ? browser : chrome
const page = api.runtime.getURL('graph.html')

api.action.onClicked.addListener(async () => {
  const tabs = await api.tabs.query({})
  const open = tabs.find((t) => t.url && t.url.startsWith(page))
  if (open) {
    await api.tabs.update(open.id, { active: true })
    await api.windows.update(open.windowId, { focused: true })
  } else {
    await api.tabs.create({ url: page })
  }
})

// sleep tabs nobody has opened in a week, if that's switched on.
// sleeping keeps the tab but frees its memory, it wakes up when you click it
const WEEK = 7 * 86400000
async function sleepOld() {
  const { autosleep } = await api.storage.local.get('autosleep')
  if (!autosleep) return
  // the zen build can see every workspace
  const tabs = api.zenSpaces ? (await api.zenSpaces.read()).tabs : await api.tabs.query({})
  const old = tabs.filter((t) => !t.discarded && !t.active && !t.pinned && !t.audible && t.lastAccessed && Date.now() - t.lastAccessed > WEEK && !t.url.startsWith(page))
  // one at a time, since chrome doesn't take a list
  for (const t of old) await api.tabs.discard(t.id).catch(() => {})
}
// only set the alarm if it isn't there, or every wake-up would start the hour again
api.alarms.get('sleep').then((a) => { if (!a) api.alarms.create('sleep', { periodInMinutes: 60 }) })
api.alarms.onAlarm.addListener((a) => { if (a.name === 'sleep') sleepOld() })
api.storage.onChanged.addListener((change) => { if (change.autosleep) sleepOld() })
api.runtime.onStartup.addListener(sleepOld)
