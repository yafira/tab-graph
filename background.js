// the toolbar button opens the graph, or jumps to it if it's already open
const page = browser.runtime.getURL('graph.html')

browser.action.onClicked.addListener(async () => {
  const tabs = await browser.tabs.query({})
  const open = tabs.find((t) => t.url && t.url.startsWith(page))
  if (open) {
    await browser.tabs.update(open.id, { active: true })
    await browser.windows.update(open.windowId, { focused: true })
  } else {
    await browser.tabs.create({ url: page })
  }
})

// sleep tabs nobody has opened in a week, if that's switched on.
// sleeping keeps the tab but frees its memory, it wakes up when you click it
const WEEK = 7 * 86400000
async function sleepOld() {
  const { autosleep } = await browser.storage.local.get('autosleep')
  if (!autosleep) return
  // the zen build can see every workspace
  const tabs = browser.zenSpaces ? (await browser.zenSpaces.read()).tabs : await browser.tabs.query({})
  const old = tabs.filter((t) => !t.discarded && !t.active && !t.pinned && !t.audible && t.lastAccessed && Date.now() - t.lastAccessed > WEEK && !t.url.startsWith(page))
  if (old.length) await browser.tabs.discard(old.map((t) => t.id)).catch(() => {})
}
// only set the alarm if it isn't there, or every wake-up would start the hour again
browser.alarms.get('sleep').then((a) => { if (!a) browser.alarms.create('sleep', { periodInMinutes: 60 }) })
browser.alarms.onAlarm.addListener((a) => { if (a.name === 'sleep') sleepOld() })
browser.storage.onChanged.addListener((change) => { if (change.autosleep) sleepOld() })
browser.runtime.onStartup.addListener(sleepOld)
