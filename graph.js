// looseleaf. window in the middle, a hub for each site with more than one tab,
// a node for every tab, and a dashed line from a tab to the tab it was opened from

const api = typeof browser !== 'undefined' ? browser : chrome
// edge, brave and the rest count as chrome here
const inChrome = location.protocol === 'chrome-extension:'
const $ = (id) => document.getElementById(id)
const canvas = $('canvas')
const ctx = canvas.getContext('2d')
const peek = $('peek')
const list = $('list')

let nodes = []
let links = []
let index = {}
let colors = {}
let family = 'monospace'
let w = 0, h = 0, dpr = 1
let k = 1, tx = 0, ty = 0
let heat = 0
let raf = 0
let hover = null
let query = ''
let fitted = false
// true once you pan, zoom or drag. until then the graph keeps itself in frame
let touched = false
let selfId = null
const ownPage = api && api.runtime && api.runtime.getURL ? api.runtime.getURL('graph.html') : location.href
let shown = []
let alone = 0
let view = 'graph'
let groupBy = 'site'
let keyed = false
const side = location.search.includes('side')
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

// zen's workspaces. only the zen build can see them, everywhere else this stays empty
const zen = api.zenSpaces || null
let spaces = []
let spaceHere = null
let lockedSpaces = []
let spaceScope = 'all'
let zenFailed = false
async function readTabs() {
  if (!zen) return api.tabs.query({})
  try {
    const got = await zen.read()
    spaces = got.spaces
    spaceHere = got.here
    lockedSpaces = got.locked || []
    return got.tabs
  } catch (err) {
    // zen changed underneath us, so carry on without workspaces, and say so once
    spaces = []
    if (!zenFailed) say("couldn't read zen's workspaces, so this is only the one you're in")
    zenFailed = true
    console.error(err)
    return api.tabs.query({})
  }
}
// what a tab sits around: its workspace, or its window when there are no workspaces
const placeOf = (t) => t.space || 'w' + t.windowId

// favicons load once and are kept
const icons = new Map()
function icon(url) {
  if (!url || url.startsWith('chrome:')) return null
  let entry = icons.get(url)
  if (!entry) {
    entry = { img: new Image(), ok: false }
    entry.img.onload = () => { entry.ok = true; draw() }
    entry.img.src = url
    icons.set(url, entry)
  }
  return entry.ok ? entry.img : null
}

function readColors() {
  const css = getComputedStyle(document.documentElement)
  for (const key of ['bg', 'surface', 'faint', 'ink', 'muted', 'line', 'pop']) colors[key] = css.getPropertyValue('--' + key).trim()
  family = css.getPropertyValue('--pixel').trim() || 'monospace'
}

// pastel mode gives every website its own soft colour, always the same one
const PASTELS = ['#f3b6c8', '#f7cfa4', '#ece09a', '#b6e2c6', '#b5d3f2', '#d4c3f2', '#f2c4e6', '#bfe5e3']
let pastel = false
function tint(host) {
  let n = 0
  for (const ch of host) n = (n * 33 + ch.charCodeAt(0)) >>> 0
  return PASTELS[n % PASTELS.length]
}

// saved things still say tab-graph, its first name, so nothing gets lost
// tags. kept in the extension's own storage, keyed by the page's address without the #part,
// so a tag stays with a page after a restart, and comes back if the page is reopened
const store = api.storage && api.storage.local
let tags = {}
let tagFilter = null
const UNTAGGED = ' untagged'
const keyOf = (url) => (url || '').split('#')[0]
// duplicates compare the whole address, since some sites (gmail) put the page after the #
// the same page in two workspaces is there on purpose
const sameAs = (t) => (t.space || '') + ' ' + (t.url || '')

// tidying. the special filters start with a space so they can never clash with a tag
const DUPES = ' duplicates'
const WEEK = ' week'
const MONTH = ' month'
const special = (f) => f && f.startsWith(' ')
const DAY = 86400000
const age = (t) => (t.lastAccessed ? Date.now() - t.lastAccessed : 0)
let dupes = {}

// how long since a tab was last looked at, short: 3d, 2w, 4mo
function ago(t) {
  const d = age(t) / DAY
  if (!t.lastAccessed || d < 1) return ''
  if (d < 7) return Math.floor(d) + 'd'
  if (d < 60) return Math.floor(d / 7) + 'w'
  return Math.floor(d / 30) + 'mo'
}

function untouched(t, days) {
  return !t.active && t.lastAccessed && age(t) > days * DAY
}

// which tabs a filter keeps
function passes(t) {
  if (!tagFilter) return true
  if (tagFilter === UNTAGGED) return !tagsOf(t).length
  if (tagFilter === DUPES) return (dupes[sameAs(t)] || 0) > 1
  if (tagFilter === WEEK) return untouched(t, 7)
  if (tagFilter === MONTH) return untouched(t, 30)
  return tagsOf(t).includes(tagFilter)
}

// what the tidy button would close. never a pinned tab or one that's showing
function closable(tabs) {
  if (tagFilter === DUPES) {
    const groups = {}
    for (const t of tabs) (groups[sameAs(t)] = groups[sameAs(t)] || []).push(t)
    const out = []
    for (const list of Object.values(groups)) {
      // keep the pinned one, else the one showing, else the one used most recently
      list.sort((a, b) => b.pinned - a.pinned || b.active - a.active || (b.lastAccessed || 0) - (a.lastAccessed || 0))
      out.push(...list.slice(1).filter((t) => !t.pinned && !t.active))
    }
    return out
  }
  return tabs.filter((t) => !t.pinned && !t.active)
}
let inView = []
let asking = false
const tagsOf = (t) => tags[keyOf(t.url)] || []

// tags, shelves and the sleep setting are kept together in the extension's storage
let shelves = []
let autosleep = false

async function loadSaved() {
  try {
    const got = store ? await store.get(['tags', 'shelves', 'autosleep']) : JSON.parse(localStorage.getItem('tab-graph-saved') || '{}')
    tags = got.tags || {}
    shelves = got.shelves || []
    autosleep = !!got.autosleep
  } catch (err) {}
}

// resolves once it's really saved, and rejects if it couldn't be
async function save(part) {
  if (store) return store.set(part)
  try {
    localStorage.setItem('tab-graph-saved', JSON.stringify({ ...JSON.parse(localStorage.getItem('tab-graph-saved') || '{}'), ...part }))
  } catch (err) {}
}
const saveTags = () => save({ tags }).catch(() => {})

// "#Zine Ideas " becomes "zine-ideas"
function cleanTag(text) {
  return text.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-').replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 24)
}

function allTags() {
  const seen = new Set()
  for (const list of Object.values(tags)) for (const tag of list) seen.add(tag)
  return [...seen].sort()
}

function setTag(tabs, tag, on) {
  for (const t of tabs) {
    const key = keyOf(t.url)
    const list = new Set(tags[key] || [])
    if (on) list.add(tag)
    else list.delete(tag)
    if (list.size) tags[key] = [...list].sort()
    else delete tags[key]
  }
  saveTags()
  // a filter on a tag nobody has any more falls away
  if (tagFilter && !special(tagFilter) && !allTags().includes(tagFilter)) tagFilter = null
  refresh()
}

// which site a tab belongs to
function site(url) {
  try {
    const u = new URL(url)
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.hostname.replace(/^www\./, '')
    if (u.protocol === 'about:') return u.pathname === 'blank' || u.pathname === 'newtab' || u.pathname === 'home' ? 'new tab' : 'about'
    if (u.hostname === 'newtab' || u.hostname === 'new-tab-page') return 'new tab'
    return u.protocol.replace(':', '')
  } catch (err) {
    return 'new tab'
  }
}

// what a tab is gathered under: its website, or its rarest tag, the most particular thing about it
let tagFreq = {}
function hubOf(t) {
  if (groupBy !== 'tag') return site(t.url)
  const tl = tagsOf(t).slice().sort((a, b) => (tagFreq[a] || 0) - (tagFreq[b] || 0) || a.localeCompare(b))
  return tl.length ? '#' + tl[0] : 'untagged'
}

// a steady starting angle per id, so new nodes don't all pile up in one spot
function angle(id) {
  let n = 0
  for (const ch of String(id)) n = (n * 31 + ch.charCodeAt(0)) % 3600
  return (n / 3600) * Math.PI * 2
}

function build(tabs) {
  const old = index
  nodes = []
  links = []
  index = {}

  const shift = {}
  function add(id, near, spread, props) {
    const prev = old[id]
    const a = angle(id)
    const node = {
      id,
      x: prev ? prev.x : (near ? near.x : 0) + Math.cos(a) * spread,
      y: prev ? prev.y : (near ? near.y : 0) + Math.sin(a) * spread,
      vx: 0, vy: 0,
      slot: prev ? prev.slot : 0,
      ...props
    }
    nodes.push(node)
    index[id] = node
    return node
  }

  // one centre for each window, or for each workspace in the order zen has them
  const order = ['essentials', ...spaces.map((s) => s.id)]
  const rank = (p) => (order.indexOf(p) + 1 || order.length + 1)
  const places = [...new Set(tabs.map(placeOf))].sort((a, b) => rank(a) - rank(b))
  const plain = places.filter((p) => rank(p) > order.length)
  const nameOf = (p) => {
    const s = spaces.find((x) => x.id === p)
    if (s) return s.name
    if (p === 'essentials') return p
    return plain.length > 1 || places.length > 1 ? 'window ' + (plain.indexOf(p) + 1) : 'tabs'
  }

  tagFreq = {}
  for (const t of tabs) for (const tag of tagsOf(t)) tagFreq[tag] = (tagFreq[tag] || 0) + 1

  // group each place's tabs by site
  const groups = {}
  for (const t of tabs) {
    const key = placeOf(t) + ' ' + hubOf(t)
    ;(groups[key] = groups[key] || []).push(t)
  }

  // the more one-tab websites there are, the more room the rings get
  const lone = {}
  for (const list of Object.values(groups)) if (list.length === 1) lone[placeOf(list[0])] = (lone[placeOf(list[0])] || 0) + 1

  // set the centres out in a grid, far enough apart for what's around each one
  const reach = {}
  for (const p of places) reach[p] = 110
  for (const list of Object.values(groups)) {
    const p = placeOf(list[0]), m = lone[p] || 0
    const far = list.length > 1 ? 200 + 14 * Math.sqrt(list.length) + Math.min(150, 4 * m) : 135 + Math.min(70, 2 * m)
    reach[p] = Math.max(reach[p], Math.ceil(far * 0.72 / 40) * 40)
  }
  const across = Math.ceil(Math.sqrt(places.length))
  const wide = stretch()
  let top = 0
  for (let i = 0; i < places.length; i += across) {
    const line = places.slice(i, i + across)
    const tall = Math.max(...line.map((p) => reach[p]))
    const span = line.reduce((sum, p) => sum + reach[p] * 2, 0)
    let left = -span / 2
    line.forEach((p) => {
      const at = places.length === 1 ? { x: 0, y: 0 } : { x: (left + reach[p]) * wide, y: (top + tall) / wide }
      left += reach[p] * 2
      const node = add('c' + p, at, 0, { kind: 'win', r: 9, charge: 60, label: nameOf(p) })
      // when a centre has to move, what's around it moves along
      const was = old[node.id]
      node.homeX = at.x
      node.homeY = at.y
      shift[p] = was ? { x: at.x - was.homeX, y: at.y - was.homeY } : { x: 0, y: 0 }
      node.x += shift[p].x
      node.y += shift[p].y
    })
    top += tall * 2
  }

  let sites = 0
  shown = []
  for (const key in groups) {
    const list = groups[key]
    const win = index['c' + placeOf(list[0])]
    const move = shift[placeOf(list[0])]
    const host = hubOf(list[0])
    let parent = win
    if (list.length > 1) {
      sites += 1
      const fav = list.find((t) => t.favIconUrl)
      parent = add('s' + key, win, 160, { kind: 'site', r: 11, charge: 40, label: host, host, fav: groupBy !== 'tag' && fav && fav.favIconUrl, count: list.length, home: win })
      links.push({ a: win.id, b: parent.id, kind: 'spoke', len: 130 + 9 * Math.sqrt(list.length) + Math.min(150, 4 * (lone[placeOf(list[0])] || 0)) })
      if (old[parent.id]) { parent.x += move.x; parent.y += move.y }
    }
    shown.push({ key, host, tabs: list, hub: list.length > 1 ? 's' + key : null, place: places.length > 1 ? nameOf(placeOf(list[0])) : '' })
    for (const t of list) {
      const alone = list.length === 1
      const node = add('t' + t.id, parent, alone ? 110 : 40, {
        kind: 'tab', tab: t, alone, host,
        r: alone ? 4.5 : 3.5, charge: alone ? 22 : 12,
        label: alone ? host : '',
        home: win
      })
      if (old[node.id]) { node.x += move.x; node.y += move.y }
      links.push({ a: parent.id, b: 't' + t.id, kind: alone ? 'spoke' : 'leaf', len: alone ? 95 + Math.min(70, 2 * lone[placeOf(t)]) : 26 + 5 * Math.sqrt(list.length) })
    }
  }

  // by tag, a tab with more than one tag also reaches to its other tags
  if (groupBy === 'tag') {
    for (const t of tabs) {
      for (const tag of tagsOf(t)) {
        if (hubOf(t) === '#' + tag) continue
        // every tag gets a hub, even one whose tabs all sit under other tags
        const id = 's' + placeOf(t) + ' #' + tag
        let hub = index[id]
        if (!hub) {
          const win = index['c' + placeOf(t)]
          hub = add(id, win, 160, { kind: 'site', r: 11, charge: 40, label: '#' + tag, host: '#' + tag, count: tagFreq[tag], home: win })
          links.push({ a: win.id, b: id, kind: 'spoke', len: 150 })
        }
        links.push({ a: id, b: 't' + t.id, kind: 'also', len: 90 })
      }
    }
  }

  // tabs that were opened from another tab that is still open
  for (const t of tabs) {
    if (t.openerTabId != null && index['t' + t.openerTabId]) {
      links.push({ a: 't' + t.openerTabId, b: 't' + t.id, kind: 'thread', len: 70 })
    }
  }

  // the nodes are new, so point at the new version of whatever was picked or being dragged
  hover = (hover && index[hover.id]) || null
  if (!hover) { keyed = false; peek.hidden = true }
  if (drag && drag.node) {
    drag.node = index[drag.node.id] || null
    if (drag.node) drag.node.held = true
  }

  alone = nodes.filter((n) => n.alone).length
  const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's')
  $('counts').textContent = [count(tabs.length, 'tab'), count(Object.keys(groups).length, groupBy === 'tag' ? 'group' : 'site'), spaces.length ? count(places.filter((p) => p !== 'essentials').length, 'workspace') : count(places.length, 'window')].join(' · ')
  $('legend-hub').textContent = groupBy === 'tag' ? 'tag with 2 or more tabs' : 'website with 2 or more tabs'
  $('empty').hidden = tabs.length > 0 || view !== 'graph'
}

// more nodes than this and only neighbours push each other, within about this far
const BIG = 400
const NEAR = 90

// how much wider than tall the graph should settle, to suit the window it's in
function stretch() {
  return w && h ? Math.sqrt(Math.min(2, Math.max(0.6, w / h))) : 1
}

function tick() {
  const wide = stretch()
  const push = (a, b) => {
    let dx = b.x - a.x, dy = b.y - a.y
    let d2 = dx * dx + dy * dy
    if (d2 < 0.01) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 0.5 }
    const d = Math.sqrt(d2)
    // never let two nodes shove each other harder than this, or a few hundred tabs blow the layout apart
    let f = (a.charge * b.charge) / Math.max(d2, 400)
    const gap = a.r + b.r + 7
    if (d < gap) f += (gap - d) * 0.2
    const fx = (dx / d) * f, fy = (dy / d) * f
    a.vx -= fx; a.vy -= fy
    b.vx += fx; b.vy += fy
  }
  if (nodes.length <= BIG) {
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) push(nodes[i], nodes[j])
  } else {
    // with a lot of tabs, only the ones nearby push each other. the rest are too far to matter
    const cells = new Map()
    for (const n of nodes) {
      const key = Math.floor(n.x / NEAR) * 100003 + Math.floor(n.y / NEAR)
      const cell = cells.get(key)
      if (cell) cell.push(n)
      else cells.set(key, [n])
    }
    for (const [key, cell] of cells) {
      for (let i = 0; i < cell.length; i++) for (let j = i + 1; j < cell.length; j++) push(cell[i], cell[j])
      for (const step of [1, 100002, 100003, 100004]) {
        const next = cells.get(key + step)
        if (next) for (const a of cell) for (const b of next) push(a, b)
      }
    }
  }
  for (const l of links) {
    const a = index[l.a], b = index[l.b]
    const dx = b.x - a.x, dy = b.y - a.y
    const d = Math.sqrt(dx * dx + dy * dy) || 1
    // lines from the middle are measured in an oval, so the rings fill a wide window
    const far = l.kind === 'spoke' ? Math.hypot(dx / wide, dy * wide) : d
    // opener lines only tug gently so they don't pull sites apart
    const pull = (far - l.len) * (l.kind === 'thread' || l.kind === 'also' ? 0.004 : l.kind === 'leaf' ? 0.08 : 0.03)
    const fx = (dx / d) * pull, fy = (dy / d) * pull
    a.vx += fx; a.vy += fy
    b.vx -= fx; b.vy -= fy
  }
  for (const n of nodes) {
    // windows stay put and everything settles around them
    if (n.held || n.kind === 'win') { n.vx = 0; n.vy = 0; continue }
    const home = n.home || n
    n.vx -= (n.x - home.x) * 0.002 / wide
    n.vy -= (n.y - home.y) * 0.002 * wide
    n.vx *= 0.8; n.vy *= 0.8
    // a speed limit, so nothing can fly off the screen
    const speed = Math.hypot(n.vx, n.vy)
    if (speed > MAX_STEP) { n.vx *= MAX_STEP / speed; n.vy *= MAX_STEP / speed }
    n.x += n.vx; n.y += n.vy
    if (!isFinite(n.x) || !isFinite(n.y)) { n.x = Math.random() * 100; n.y = Math.random() * 100; n.vx = 0; n.vy = 0 }
  }
}

const MAX_STEP = 30

// run the layout to rest in one go, then frame it. used on open and after switching tabs
function settle() {
  touched = false
  const rounds = nodes.length > 1000 ? 160 : nodes.length > 300 ? 250 : 400
  for (let i = 0; i < rounds; i++) tick()
  // an empty graph has nothing to frame yet, so the first tab to show up gets framed instead
  if (w && nodes.length) { fit(); fitted = true } else { fitted = false }
  draw()
}

// ease moves part of the way there, for following along while things settle
function fit(ease = 1) {
  if (!nodes.length) return
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const n of nodes) {
    x0 = Math.min(x0, n.x - 60); x1 = Math.max(x1, n.x + 60)
    y0 = Math.min(y0, n.y - 20); y1 = Math.max(y1, n.y + 40)
  }
  const nk = Math.min((w - 24) / (x1 - x0), (h - 44) / (y1 - y0), 1.6)
  k += (nk - k) * ease
  tx += (w / 2 - ((x0 + x1) / 2) * nk - tx) * ease
  ty += (h / 2 - 10 - ((y0 + y1) / 2) * nk - ty) * ease
}

// put the whole graph back in view
function reframe() {
  touched = false
  peek.hidden = true
  fit()
  draw()
}

function matches(n) {
  if (!query || n.kind !== 'tab') return false
  return haystack(n.tab).includes(query)
}

// what search looks through: title, address and tags, so "#zines" finds tagged tabs
function haystack(t) {
  return ((t.title || '') + ' ' + (t.url || '') + ' ' + tagsOf(t).map((x) => '#' + x).join(' ')).toLowerCase()
}

// where enter goes from the search box: titles before addresses and tags, then the one used last
function firstMatch() {
  if (!query) return null
  const inTitle = (n) => (n.tab.title || '').toLowerCase().includes(query)
  return nodes.filter(matches).sort((a, b) => inTitle(b) - inTitle(a) || (b.tab.lastAccessed || 0) - (a.tab.lastAccessed || 0))[0] || null
}

// a trail: the tab it all started from, and every tab opened from it since, in order
function trail(t) {
  const byId = {}
  for (const n of nodes) if (n.kind === 'tab') byId[n.tab.id] = n.tab
  let root = t
  const up = new Set([t.id])
  while (root.openerTabId != null && byId[root.openerTabId] && !up.has(root.openerTabId)) {
    up.add(root.openerTabId)
    root = byId[root.openerTabId]
  }
  const kids = {}
  for (const x of Object.values(byId)) {
    if (x.openerTabId != null && byId[x.openerTabId]) (kids[x.openerTabId] = kids[x.openerTabId] || []).push(x)
  }
  const out = []
  const seen = new Set()
  const walk = (x, depth) => {
    if (seen.has(x.id)) return
    seen.add(x.id)
    out.push({ t: x, depth })
    for (const c of kids[x.id] || []) walk(c, depth + 1)
  }
  walk(root, 0)
  return out
}

// a trail as a markdown list, indented the way it branched
function trailText(steps) {
  return steps.map((s) => '  '.repeat(s.depth) + '- [' + (s.t.title || s.t.url).replace(/[[\]]/g, '') + '](' + s.t.url + ')').join('\n')
}

function clip(text, max) {
  return text.length > max ? text.slice(0, max - 1) + '…' : text
}

function draw() {
  if (!w) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  ctx.translate(tx, ty)
  ctx.scale(k, k)
  ctx.lineCap = 'round'
  const thin = 1 / Math.min(k, 1)
  // pointing at a tab lights up the trail it belongs to
  let path = null
  if (hover && hover.kind === 'tab') {
    const steps = trail(hover.tab)
    if (steps.length > 1) path = new Set(steps.map((x) => 't' + x.t.id))
  }

  for (const l of links) {
    const a = index[l.a], b = index[l.b]
    // the lines from the middle to one-tab websites only add noise, so they're left out
    if (l.kind === 'spoke' && b.alone) continue
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    if (l.kind === 'thread' && path && path.has(l.a) && path.has(l.b)) {
      ctx.setLineDash([])
      ctx.lineWidth = 1.4 * thin
      ctx.strokeStyle = colors.ink
    } else if (l.kind === 'also') {
      ctx.setLineDash([1 * thin, 4 * thin])
      ctx.lineWidth = 1 * thin
      ctx.strokeStyle = colors.muted
    } else if (l.kind === 'thread') {
      ctx.setLineDash([3 * thin, 3 * thin])
      ctx.lineWidth = 1 * thin
      ctx.strokeStyle = colors.muted
    } else {
      ctx.setLineDash([])
      ctx.lineWidth = (l.kind === 'leaf' ? 0.6 : 0.8) * thin
      ctx.strokeStyle = colors.line
    }
    ctx.stroke()
  }
  ctx.setLineDash([])

  ctx.lineJoin = 'round'

  const names = []
  const hits = query ? nodes.filter(matches).length : 0
  const named = hits > 0 && hits <= 12
  const next = firstMatch()
  for (const n of nodes) {
    const hot = n === hover
    const found = matches(n) || (path && path.has(n.id))
    const faded = query && n.kind === 'tab' && !found
    // tabs left alone for a long time fade, unless that's what you're looking at
    let fade = 1
    if (n.kind === 'tab' && !hot && !found && tagFilter !== WEEK && tagFilter !== MONTH) {
      if (untouched(n.tab, 30)) fade = 0.5
      else if (untouched(n.tab, 7)) fade = 0.7
    }
    ctx.globalAlpha = faded ? 0.25 : fade

    const lit = hot || found
    const hue = pastel && n.host ? tint(n.host) : null

    if (n.kind === 'win') {
      // the middle: a small ink square
      const s = n.r * 1.3
      ctx.fillStyle = colors.pop
      ctx.fillRect(n.x - s / 2, n.y - s / 2, s, s)
    } else if (n.kind === 'site') {
      // a website hub: a round badge with its favicon in it, grey unless pastel is on
      ctx.beginPath()
      ctx.arc(n.x, n.y, n.r, 0, 7)
      ctx.fillStyle = lit ? colors.ink : hue || colors.surface
      ctx.fill()
      ctx.lineWidth = (lit ? 1.6 : 1) * thin
      ctx.strokeStyle = colors.ink
      ctx.stroke()
      const img = icon(n.fav)
      const s = n.r * 1.1
      if (img) {
        ctx.filter = pastel ? 'none' : 'grayscale(1)'
        try { ctx.drawImage(img, n.x - s / 2, n.y - s / 2, s, s) } catch (err) {}
        ctx.filter = 'none'
      }
    } else {
      // a tab. sleeping ones are hollow
      ctx.beginPath()
      ctx.arc(n.x, n.y, n.r, 0, 7)
      if (n.tab.discarded && !lit) {
        ctx.fillStyle = colors.bg
        ctx.fill()
        ctx.lineWidth = 1 * thin
        ctx.strokeStyle = hue || colors.muted
        ctx.stroke()
      } else {
        ctx.fillStyle = lit ? colors.ink : hue || (n.alone ? colors.ink : colors.muted)
        ctx.fill()
        // pastels are faint on the light background, so they get an outline there
        if (hue && !lit && document.documentElement.dataset.theme === 'light') {
          ctx.lineWidth = 0.8 * thin
          ctx.strokeStyle = colors.muted
          ctx.stroke()
        }
      }
    }

    // a tagged tab gets a small square at its shoulder, in the tag's colour when pastel is on
    if (n.kind === 'tab') {
      const tl = tagsOf(n.tab)
      if (tl.length) {
        const s = 3.2 * Math.max(thin, 1)
        ctx.fillStyle = pastel ? tint(tl[0]) : colors.pop
        ctx.fillRect(n.x + n.r * 0.7, n.y - n.r * 0.7 - s, s, s)
      }
    }

    // the one picked with the arrow keys, or the one enter goes to, gets a square around it
    if ((hot && keyed) || n === next) {
      const s = n.r + 3 / k
      ctx.lineWidth = 1 * thin
      ctx.strokeStyle = colors.pop
      ctx.strokeRect(n.x - s, n.y - s, s * 2, s * 2)
    }

    // a ring around the tab that's showing in its window
    if (n.kind === 'tab' && n.tab.active) {
      ctx.beginPath()
      ctx.arc(n.x, n.y, n.r + 3, 0, 7)
      ctx.lineWidth = 1 * thin
      ctx.strokeStyle = colors.pop
      ctx.stroke()
    }

    // when there are lots of one-tab websites, their names wait until you zoom in, point at one or search
    const crowded = alone > 25 && k < 1.6
    let text = n.alone && crowded && !hot && !found ? '' : n.label
    // a search that found only a few tabs names them
    if (n === next || (named && n.kind === 'tab' && matches(n))) text = clip(n.tab.title || n.label, 28)
    if (text) names.push({ n, text, alpha: ctx.globalAlpha, lit, must: hot || n === next || (named && found) || n.kind !== 'tab' })
  }
  drawNames(names)
  ctx.globalAlpha = 1
}

// names go on last, each in the clearest spot around its dot. hubs and whatever you're
// pointing at always get one, the rest are left off when there's no room
function drawNames(names) {
  const size = 11
  ctx.font = size / k + 'px ' + family
  ctx.lineWidth = 4 / k
  ctx.strokeStyle = colors.bg
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  const dots = nodes.map((n) => ({ n, x: n.x * k + tx, y: n.y * k + ty, r: n.r * k }))
    .filter((d) => d.x > -80 && d.x < w + 80 && d.y > -40 && d.y < h + 40)
  const seen = new Set(dots.map((d) => d.n))
  const taken = []
  const rank = (x) => (x.n === hover ? 0 : x.n.kind === 'win' ? 1 : x.n.kind === 'site' ? 2 : x.must ? 3 : 4)
  names = names.filter((x) => seen.has(x.n)).sort((a, b) => rank(a) - rank(b))
  for (const { n, text, alpha, lit, must } of names) {
    const wide = ctx.measureText(text).width * k
    const x = n.x * k + tx, y = n.y * k + ty, r = n.r * k
    // below, above, right, left
    const spots = [[x - wide / 2, y + r + 5], [x - wide / 2, y - r - 5 - size], [x + r + 6, y - size / 2], [x - r - 6 - wide, y - size / 2]]
    let best = 0, low = Infinity
    spots.forEach(([bx, by], i) => {
      // staying put wins ties, so names don't hop around while things move
      let cost = i === n.slot ? 0 : i === 0 ? 0.4 : 0.8
      for (const t of taken) if (bx < t.x + t.w + 4 && bx + wide + 4 > t.x && by < t.y + size + 2 && by + size + 2 > t.y) cost += 20
      for (const d of dots) {
        if (d.n === n) continue
        const cx = Math.max(bx, Math.min(d.x, bx + wide)), cy = Math.max(by, Math.min(d.y, by + size))
        if (Math.hypot(d.x - cx, d.y - cy) < d.r + 1) cost += d.n.kind === 'tab' && !d.n.alone ? 2 : 6
      }
      // and not cut off by the edge
      if (bx < 4 || bx + wide > w - 4) cost += 12
      if (cost < low) { low = cost; best = i }
    })
    if (!must && low >= 6) continue
    n.slot = best
    const [bx, by] = spots[best]
    taken.push({ x: bx, y: by, w: wide })
    ctx.globalAlpha = alpha
    ctx.fillStyle = lit || n.kind !== 'tab' ? colors.ink : colors.muted
    const wx = (bx + wide / 2 - tx) / k, wy = (by - ty) / k
    ctx.strokeText(text, wx, wy)
    ctx.fillText(text, wx, wy)
  }
}

function loop() {
  raf = 0
  if (heat > 0) {
    tick()
    heat -= 1
    if (!touched) fit(heat ? 0.15 : 1)
  }
  draw()
  if (heat > 0) raf = requestAnimationFrame(loop)
}

function warm(amount) {
  if (calm) {
    for (let i = 0; i < amount; i++) tick()
    heat = 0
    if (!touched && w) fit()
  } else {
    heat = Math.max(heat, amount)
  }
  if (!raf) raf = requestAnimationFrame(loop)
}

// one line if the header fits, two tidy ones if it doesn't
const bar = document.querySelector('.bar')
function fitBar() {
  bar.classList.remove('two')
  if (side) return
  const parts = [...bar.children].filter((x) => x.offsetWidth)
  const first = parts[0].getBoundingClientRect().bottom
  bar.classList.toggle('two', parts.some((x) => x.getBoundingClientRect().top > first))
}

function resize() {
  const box = canvas.getBoundingClientRect()
  if (!box.width || !box.height) return
  w = box.width; h = box.height
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  if (nodes.length && !touched) {
    fit()
    // a new window shape gets a new oval
    if (fitted) warm(60)
    fitted = true
  }
  draw()
}

function at(px, py) {
  const x = (px - tx) / k, y = (py - ty) / k
  const slack = Math.max(4, 6 / k)
  let best = null, bestD = Infinity
  for (const n of nodes) {
    const d = Math.hypot(n.x - x, n.y - y) - n.r
    if (d < slack && d < bestD) { best = n; bestD = d }
  }
  return best
}

function showPeek(n, px, py) {
  if (!n || n.kind === 'win') { peek.hidden = true; return }
  const [title, sub] = peek.children
  if (n.kind === 'site') {
    title.textContent = n.label
    sub.textContent = n.count + (n.count === 1 ? ' tab' : ' tabs')
  } else {
    title.textContent = n.tab.title || 'untitled'
    const tl = tagsOf(n.tab)
    const extra = [
      ...tl.map((x) => '#' + x),
      dupes[sameAs(n.tab)] > 1 && 'open ' + dupes[sameAs(n.tab)] + '×',
      ago(n.tab) && 'last opened ' + ago(n.tab) + ' ago'
    ].filter(Boolean)
    sub.textContent = clip((n.tab.url || '').replace(/^https?:\/\/(www\.)?/, ''), 70) + (extra.length ? '  ' + extra.join(' · ') : '')
  }
  peek.hidden = false
  peek.style.left = Math.max(8, Math.min(px + 14, w - peek.offsetWidth - 8)) + 'px'
  peek.style.top = Math.max(8, Math.min(py + 14, h - peek.offsetHeight - 8)) + 'px'
}

// pointer handling
let drag = null
let moved = 0

function local(e) {
  const box = canvas.getBoundingClientRect()
  return [e.clientX - box.left, e.clientY - box.top]
}

canvas.addEventListener('pointerdown', (e) => {
  closeMenu()
  if (e.button !== 0) return
  canvas.setPointerCapture(e.pointerId)
  const [px, py] = local(e)
  const node = at(px, py)
  drag = { node, px, py }
  moved = 0
  if (node) node.held = true
  canvas.classList.add('grabbing')
  peek.hidden = true
})

canvas.addEventListener('pointermove', (e) => {
  const [px, py] = local(e)
  if (drag) {
    const dx = px - drag.px, dy = py - drag.py
    moved += Math.abs(dx) + Math.abs(dy)
    if (moved > 6) touched = true
    drag.px = px; drag.py = py
    if (drag.node) {
      drag.node.x += dx / k
      drag.node.y += dy / k
      warm(40)
    } else {
      tx += dx; ty += dy
      draw()
    }
    return
  }
  if (!menu.hidden) return
  const node = at(px, py)
  if (node !== hover) {
    hover = node
    keyed = false
    canvas.classList.toggle('over', !!node && node.kind === 'tab')
    draw()
  }
  showPeek(node, px, py)
})

async function release(e) {
  canvas.classList.remove('grabbing')
  if (!drag) return
  const { node } = drag
  if (node) node.held = false
  drag = null
  if (moved > 6 || !node || node.kind !== 'tab') return
  try {
    if (e.shiftKey) {
      await closeTabs([node.tab])
    } else {
      await goTo(node.tab)
    }
  } catch (err) {
    // the tab was already gone. the next refresh clears it
    refresh()
  }
}
canvas.addEventListener('pointerup', release)
canvas.addEventListener('pointercancel', release)
canvas.addEventListener('pointerleave', () => { hover = null; peek.hidden = true; draw() })

canvas.addEventListener('wheel', (e) => {
  e.preventDefault()
  const [px, py] = local(e)
  const next = Math.min(5, Math.max(0.15, k * Math.exp(-e.deltaY * 0.0015)))
  tx = px - ((px - tx) / k) * next
  ty = py - ((py - ty) / k) * next
  k = next
  touched = true
  draw()
}, { passive: false })

// double-click empty space to see everything again
canvas.addEventListener('dblclick', (e) => {
  if (!at(...local(e))) reframe()
})

// the right-click menu. the same things the tab strip lets you do
const menu = $('menu')

function closeMenu() {
  menu.hidden = true
  if (openPick) {
    const b = pickFor(openPick)
    if (b) b.setAttribute('aria-expanded', false)
  }
  openPick = null
}

// one line for the first time. it goes for good once you press got it or right-click something
let hinted = false
try { hinted = !!localStorage.getItem('tab-graph-hinted') } catch (err) {}
function showHint() {
  $('hint').hidden = hinted || view !== 'graph' || !inView.length
}
function doneHinting() {
  if (hinted) return
  hinted = true
  try { localStorage.setItem('tab-graph-hinted', '1') } catch (err) {}
  showHint()
}
$('hint-ok').onclick = doneHinting

// where the keyboard was before the menu opened, so escape can go back there
let menuFrom = null
function leaveMenu() {
  const pick = openPick
  closeMenu()
  // the row may have been redrawn since
  if (pick) menuFrom = pickFor(pick)
  if (menuFrom && menuFrom.isConnected) menuFrom.focus({ preventScroll: true })
}

// up and down move through the menu, home and end jump
menu.addEventListener('keydown', (e) => {
  const all = [...menu.querySelectorAll('button, input')]
  const at = all.indexOf(document.activeElement)
  const typing = e.target.tagName === 'INPUT'
  let to = null
  if (e.key === 'ArrowDown') to = all[(at + 1) % all.length]
  else if (e.key === 'ArrowUp') to = all[(at - 1 + all.length) % all.length]
  else if (e.key === 'Home' && !typing) to = all[0]
  else if (e.key === 'End' && !typing) to = all[all.length - 1]
  else if (e.key === 'Escape') leaveMenu()
  else return
  e.preventDefault()
  e.stopPropagation()
  if (to) to.focus({ preventScroll: true })
})

// redraw part of the page without losing the keyboard's place in it.
// it goes back to the same button, or to whatever is in that spot now
function keepPlace(box, redraw, fallback) {
  const was = box.contains(document.activeElement) ? document.activeElement : null
  const keyOfButton = (b) => b.dataset.key || b.textContent
  const place = was ? [...box.querySelectorAll('button')].indexOf(was) : -1
  redraw()
  if (!was || was.isConnected) return
  const all = [...box.querySelectorAll('button')]
  const to = all.find((b) => keyOfButton(b) === keyOfButton(was)) || fallback(all, place)
  if (to) to.focus({ preventScroll: true })
}

// run a tab action, and if the tab is already gone just redraw
async function act(fn) {
  closeMenu()
  try {
    await fn()
  } catch (err) {}
  later()
}

function item(label, fn, danger) {
  const b = document.createElement('button')
  b.textContent = label
  b.setAttribute('role', 'menuitem')
  if (danger) b.className = 'danger'
  b.onclick = () => act(fn)
  return b
}

function head(text) {
  const d = document.createElement('div')
  d.className = 'head'
  d.textContent = text
  return d
}

// a short note at the bottom. it leaves after a while, but not while you're pointing at it
const note = $('note')
let noteTimer = 0
function hideNote() {
  clearTimeout(noteTimer)
  note.hidden = true
}
function say(text, undo) {
  const parts = [el('span', '', text)]
  if (undo) {
    const b = el('button', '', 'undo')
    b.onclick = () => { hideNote(); undo() }
    parts.push(b)
  }
  note.replaceChildren(...parts)
  note.hidden = false
  waitNote()
}
function waitNote() {
  clearTimeout(noteTimer)
  noteTimer = setTimeout(hideNote, 10000)
}
note.addEventListener('pointerenter', () => clearTimeout(noteTimer))
note.addEventListener('pointerleave', waitNote)
const many = (n) => n + (n === 1 ? ' tab' : ' tabs')

// close tabs and say which ones closed. the zen build has its own way, safe across workspaces
async function shut(tabs) {
  const ids = tabs.map((t) => t.id)
  if (!zen) {
    await api.tabs.remove(ids)
    return tabs
  }
  const closed = new Set(await zen.close(ids))
  return tabs.filter((t) => closed.has(t.id))
}

// the last big close is also kept on the shelf, for when undo has already gone.
// the next big one takes its place
const MANY = 5
const keptOn = () => shelves.filter((x) => x.closed)
async function keepClosed(tabs) {
  const made = new Map()
  for (const t of tabs.filter(reopenable)) {
    const space = spaces.find((s) => s.id === t.space) || null
    if (!made.has(space)) {
      const shelf = { id: Date.now().toString(36) + '-c' + made.size, name: 'just closed', closed: true, at: Date.now(), items: [] }
      if (space) shelf.space = { id: space.id, name: space.name }
      made.set(space, shelf)
    }
    const { items } = made.get(space)
    if (!items.some((x) => x.url === t.url)) items.push(shelfItem(t))
  }
  if (!made.size) return false
  const next = [...made.values(), ...shelves.filter((x) => !x.closed)]
  try {
    await save({ shelves: next })
  } catch (err) {
    return false
  }
  shelves = next
  return true
}

// close tabs and offer to bring them back. spare is off when they're already safe somewhere else
async function closeTabs(tabs, spare = true) {
  // on the shelf first, so nothing's lost if the browser quits halfway
  const kept = spare && tabs.length >= MANY && await keepClosed(tabs)
  const gone = await shut(tabs)
  if (kept) {
    // anything that didn't close doesn't belong there
    const stayed = tabs.filter((t) => !gone.includes(t)).map((t) => t.url)
    for (const x of keptOn()) takeOff(x.id, stayed)
    setShelfCount()
  }
  if (!gone.length) return
  say('closed ' + many(gone.length) + (kept ? '. they\'re on the shelf too' : ''), async () => {
    const back = await bringBack(gone)
    if (kept) for (const x of keptOn()) takeOff(x.id, back)
  })
}

// chrome only puts tabs to sleep one at a time
const sleepTabs = (tabs) => Promise.all(tabs.map((t) => api.tabs.discard(t.id).catch(() => {})))

// open a tab that's already asleep, so opening hundreds doesn't load them all at once.
// chrome can't make one, so there each tab loads, a few at a time, and then goes to sleep
const AT_ONCE = 5
const loading = new Set()
async function openAsleep(made, title) {
  if (!inChrome) return api.tabs.create({ ...made, discarded: true, title })
  while (loading.size >= AT_ONCE) await Promise.race(loading)
  const tab = await api.tabs.create(made)
  const nap = napWhenLoaded(tab.id).catch(() => {}).then(() => loading.delete(nap))
  loading.add(nap)
  return tab
}
async function napWhenLoaded(id) {
  const until = Date.now() + 10000
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  let t = await api.tabs.get(id)
  while (t.status !== 'complete' && Date.now() < until) {
    await wait(200)
    t = await api.tabs.get(id)
  }
  // a moment more for its icon
  await wait(300)
  t = await api.tabs.get(id)
  // one that never got anywhere has no address yet, and would wake up blank
  if (!t.active && t.url && t.url !== 'about:blank') await api.tabs.discard(id)
}

// bring closed tabs back. the browser remembers the last 25 or so with their history and place,
// anything older is opened again from its address. returns the addresses that came back
async function bringBack(tabs) {
  const here = (await api.tabs.query({ active: true, currentWindow: true }))[0]
  const left = tabs.slice()
  const back = []
  const take = (url) => {
    const i = left.findIndex((t) => t.url === url)
    if (i < 0) return null
    const t = left.splice(i, 1)[0]
    back.push(t.url)
    return t
  }
  // in zen, back to the workspace it was in
  const settleIn = async (tab, t) => {
    if (!tab || !t) return
    // the browser doesn't always remember it was pinned, and only pinned tabs can go back in a folder
    if (t.pinned) await api.tabs.update(tab.id, { pinned: true }).catch(() => {})
    if (zen && t.space && t.space !== 'essentials') await zen.moveTo(tab.id, t.space, ...(t.folderId ? [t.folderId] : [])).catch(() => {})
  }
  try {
    for (const s of await api.sessions.getRecentlyClosed()) {
      if (!left.length) break
      // closing the last tab of a window closes the window, so it comes back whole
      const urls = s.tab ? [s.tab.url] : s.window && s.window.tabs ? s.window.tabs.map((t) => t.url) : []
      if (!urls.length || !urls.every((u) => left.some((t) => t.url === u))) continue
      const id = (s.tab || s.window).sessionId
      const got = await api.sessions.restore(id).catch(() => null)
      if (!got) continue
      const taken = urls.map(take)
      if (s.tab) await settleIn(got.tab, taken[0])
    }
  } catch (err) {}
  const open = new Set((await api.windows.getAll()).map((x) => x.id))
  for (const t of left.slice().sort((a, b) => a.index - b.index)) {
    const made = { url: t.url, active: false }
    if (open.has(t.windowId)) { made.windowId = t.windowId; made.index = t.index }
    // a place that no longer exists shouldn't stop the tab from opening
    const tab = await openAsleep(made, t.title || t.url).catch(() => api.tabs.create(made)).catch(() => api.tabs.create({ url: t.url, active: false })).catch(() => null)
    if (tab) await settleIn(tab, take(t.url))
  }
  // stay on the page you were on
  if (here) await goTo(here).catch(() => {})
  if (left.length) say(many(left.length) + " couldn't be reopened")
  later()
  return back
}

// where a shelf's tabs came from. by id, or by name if it came from another browser's backup.
// null if that workspace is gone, or there are no workspaces
const spaceOf = (shelf) => (shelf.space && (spaces.find((s) => s.id === shelf.space.id) || spaces.find((s) => s.name === shelf.space.name))) || null
// a locked workspace keeps its shelf to itself too
const openShelves = () => shelves.filter((x) => !x.space || !lockedSpaces.includes(x.space.id))
const sameShelf = (x, name, space) => x.name === name && (x.space ? x.space.id : null) === (space ? space.id : null)

// open a page from a shelf, back in its workspace. says whether it opened
async function reopen(x, shelf, show, asleep) {
  const space = spaceOf(shelf)
  const made = { url: x.url, active: !asleep && show && !space }
  const tab = await (asleep ? openAsleep(made, x.title || x.url) : api.tabs.create(made)).catch(() => null)
  if (tab && space) {
    await zen.moveTo(tab.id, space.id).catch(() => {})
    if (show) await zen.goTo(tab.id).catch(() => {})
  }
  return !!tab
}

// take pages off a shelf by address, since the shelf may have changed since it was drawn
function takeOff(id, urls) {
  shelves = shelves
    .map((x) => (x.id === id ? { ...x, items: x.items.filter((y) => !urls.includes(y.url)) } : x))
    .filter((x) => x.items.length)
  save({ shelves }).catch(() => {})
  drawList()
  setShelfCount()
}

// pinned tabs into bookmarks: looseleaf, then a folder for each workspace, then zen's own folders.
// essentials are left alone. nothing closes until every bookmark has been checked
let booking = false
let booked = null
const bookable = (t) => t.pinned && t.space !== 'essentials' && reopenable(t)
const plainUrl = (url) => { try { return new URL(url).href } catch (err) { return url } }

// the other bookmarks folder. chrome has two of them when you're signed in, so use the one that syncs
async function otherBookmarks() {
  if (!inChrome) return 'unfiled_____'
  const all = (await api.bookmarks.getTree())[0].children
  const other = all.filter((x) => x.folderType === 'other')
  return (other.find((x) => x.syncing) || other[0] || all.find((x) => x.id === '2') || all[0]).id
}

async function makeBookmarks(tabs) {
  // asks the first time only. it has to come straight from the click
  const ok = await api.permissions.request({ permissions: ['bookmarks'] }).catch(() => false)
  if (!ok || !api.bookmarks) return say("bookmarks weren't allowed, so nothing changed")
  booking = true
  booked = null
  drawTagbar()
  try {
    // find a folder by name, or make it
    const folders = new Map()
    const folder = async (parentId, title) => {
      const key = parentId + ' ' + title
      if (!folders.has(key)) {
        const there = (await api.bookmarks.getChildren(parentId)).find((x) => !x.url && x.type !== 'separator' && x.title === title)
        folders.set(key, (there || await api.bookmarks.create({ parentId, title })).id)
      }
      return folders.get(key)
    }
    const urlsIn = async (id) => new Set((await api.bookmarks.getChildren(id)).filter((x) => x.url).map((x) => plainUrl(x.url)))
    const root = await folder(await otherBookmarks(), 'looseleaf')
    const have = new Map()
    const home = new Map()
    let made = 0
    for (const t of tabs) {
      const space = spaces.find((s) => s.id === t.space)
      let id = await folder(root, space ? space.name : 'pinned')
      for (const name of t.folders || []) id = await folder(id, name)
      home.set(t, id)
      if (!have.has(id)) have.set(id, await urlsIn(id))
      const url = plainUrl(t.url)
      if (have.get(id).has(url)) continue
      const done = await api.bookmarks.create({ parentId: id, title: t.title || t.url, url }).catch(() => null)
      if (done) { have.get(id).add(url); made += 1 }
    }
    // look again at what was really saved, and only offer to close those
    const saved = new Map()
    for (const id of new Set(home.values())) saved.set(id, await urlsIn(id))
    const safe = tabs.filter((t) => saved.get(home.get(t)).has(plainUrl(t.url)))
    booked = { made, already: safe.length - made, missed: tabs.length - safe.length, tabs: safe.filter((t) => !t.active) }
  } catch (err) {
    console.error(err)
    say("couldn't finish saving bookmarks, so nothing closed")
  }
  booking = false
  drawTagbar()
}

// what the tidy row says once they're saved
function bookedBar(box) {
  const { made, already, missed, tabs } = booked
  const said = [made && 'saved ' + made + (made === 1 ? ' bookmark' : ' bookmarks'), already > 0 && already + ' already there', missed && missed + " couldn't be saved"].filter(Boolean).join(', ')
  const done = () => { booked = null; drawTagbar() }
  box.append(el('span', 'q', said + '.'))
  if (tabs.length) {
    const yes = el('button', 'do', 'close the ' + many(tabs.length).replace(' tab', ' pinned tab'))
    yes.onclick = () => { booked = null; act(() => closeTabs(tabs, false)) }
    box.append(yes)
  }
  const no = el('button', 'do', tabs.length ? 'keep them' : 'ok')
  no.onclick = done
  box.append(no)
}

// a backup is a small json file with your tags and shelf
function saveBackup() {
  const data = { app: 'tab-graph', version: 1, saved: new Date().toISOString(), tags, shelves }
  saveFile('looseleaf-' + today() + '.json', JSON.stringify(data, null, 2), 'application/json')
}

function today() {
  const d = new Date()
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

function saveFile(name, text, type) {
  const a = el('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

function pickFile(accept, then) {
  const input = el('input')
  input.type = 'file'
  input.accept = accept
  input.onchange = () => { if (input.files[0]) then(input.files[0]) }
  input.click()
}
const pickBackup = () => pickFile('.json,application/json', loadBackup)

// loading adds to what's here. it never removes a tag or a page from the shelf
async function loadBackup(file) {
  let data = null
  try { data = JSON.parse(await file.text()) } catch (err) {}
  if (!data || data.app !== 'tab-graph' || data.version !== 1) return say("that file isn't a looseleaf backup")

  const text = (x) => (typeof x === 'string' ? x : '')
  const nextTags = { ...tags }
  let tagged = 0
  for (const [url, list] of Object.entries(data.tags || {})) {
    if (!Array.isArray(list) || !/^[a-z][a-z0-9+.-]*:/i.test(url)) continue
    const have = nextTags[url] || []
    const all = [...new Set([...have, ...list.map((x) => cleanTag(text(x))).filter(Boolean)])].sort()
    if (all.length > have.length) { nextTags[url] = all; tagged += 1 }
  }

  const nextShelves = shelves.map((x) => ({ ...x, items: [...x.items] }))
  let added = 0
  for (const from of Array.isArray(data.shelves) ? data.shelves : []) {
    if (!from || !text(from.name) || !Array.isArray(from.items)) continue
    const space = from.space && text(from.space.id) && text(from.space.name) ? { id: from.space.id, name: from.space.name } : null
    let to = nextShelves.find((x) => sameShelf(x, from.name, space))
    if (!to) {
      to = { id: Date.now().toString(36) + '-' + nextShelves.length, name: from.name, items: [], at: Number(from.at) || Date.now() }
      if (space) to.space = space
      nextShelves.push(to)
    }
    for (const x of from.items) {
      if (!x || !reopenable({ url: text(x.url) }) || to.items.some((y) => y.url === x.url)) continue
      to.items.push({ url: x.url, title: text(x.title), fav: text(x.fav) })
      added += 1
    }
  }
  const kept = nextShelves.filter((x) => x.items.length)

  try {
    await save({ tags: nextTags, shelves: kept })
  } catch (err) {
    return say("couldn't save that backup, so nothing changed")
  }
  tags = nextTags
  shelves = kept
  setShelfCount()
  later()
  say(tagged || added ? 'added tags on ' + tagged + (tagged === 1 ? ' page' : ' pages') + ' and ' + many(added) + ' to the shelf' : 'everything in that backup is already here')
}

// exporting: the tabs you're looking at, in the same sections, as [[name, folder…], tabs]
function sections() {
  const mine = (tabs) => tabs.filter((t) => reopenable(t) && (!query || haystack(t).includes(query)))
  let out = []
  if (view === 'time') out = timeBuckets().map(([name, tabs]) => [[name], mine(tabs)])
  else if (bySpace()) {
    const at = new Map()
    for (const t of inView) {
      const s = spaces.find((x) => x.id === t.space)
      const path = [s ? s.name : t.space === 'essentials' ? 'essentials' : 'no workspace', ...(t.folders || [])]
      const key = (s ? s.id : path[0]) + ' ' + (t.folderId || '')
      if (!at.has(key)) at.set(key, [path, []])
      at.get(key)[1].push(t)
    }
    // zen's own order, with each workspace kept together
    const place = (name) => (name === 'essentials' ? -1 : name === 'no workspace' ? spaces.length : spaces.findIndex((s) => s.name === name))
    out = [...at.values()].sort((a, b) => place(a[0][0]) - place(b[0][0])).map(([path, tabs]) => [path, mine(tabs)])
  } else out = byHost().map((g) => [[g.host + (g.place ? ' · ' + g.place : '')], mine(g.tabs)])
  return out.filter((x) => x[1].length)
}

const flat = (text) => (text || '').replace(/\s+/g, ' ').trim()
const nameOfTab = (t) => flat(t.title) || t.url
const mdLink = (t) => '[' + nameOfTab(t).replace(/[\\[\]]/g, '\\$&') + '](' + (/[()\s]/.test(t.url) ? '<' + t.url + '>' : t.url) + ')'

function asMarkdown(parts) {
  const lines = ['# tabs, ' + today()]
  for (const [path, tabs] of parts) {
    lines.push('', '## ' + path.map(flat).join(' / '), '')
    for (const t of tabs) lines.push('- ' + [mdLink(t), ...tagsOf(t).map((x) => '#' + x)].join(' '))
  }
  return lines.join('\n') + '\n'
}

// the bookmarks file every browser can import
function asBookmarks(parts) {
  const safe = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const lines = ['<!DOCTYPE NETSCAPE-Bookmark-file-1>', '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">', '<TITLE>Bookmarks</TITLE>', '<H1>Bookmarks</H1>', '<DL><p>', '<DT><H3>looseleaf ' + today() + '</H3>', '<DL><p>']
  for (const [path, tabs] of parts) {
    lines.push('<DT><H3>' + safe(path.map(flat).join(' / ')) + '</H3>', '<DL><p>')
    for (const t of tabs) lines.push('<DT><A HREF="' + safe(t.url) + '"' + (tagsOf(t).length ? ' TAGS="' + safe(tagsOf(t).join(',')) + '"' : '') + '>' + safe(nameOfTab(t)) + '</A>')
    lines.push('</DL><p>')
  }
  return [...lines, '</DL><p>', '</DL><p>'].join('\n') + '\n'
}

function asSheet(parts) {
  // a title that starts like a formula would run as one, so it gets a quote in front
  const cell = (x) => '"' + String(x).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"'
  const rows = [['title', 'address', 'section', 'pinned', 'tags', 'last opened']]
  for (const [path, tabs] of parts) {
    for (const t of tabs) rows.push([nameOfTab(t), t.url, path.map(flat).join(' / '), t.pinned ? 'yes' : '', tagsOf(t).join(' '), t.lastAccessed ? new Date(t.lastAccessed).toISOString().slice(0, 10) : ''])
  }
  // the mark at the start lets excel read accents
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

const KINDS = {
  md: [asMarkdown, 'text/markdown'],
  html: [asBookmarks, 'text/html'],
  csv: [asSheet, 'text/csv']
}
function exportTabs(kind) {
  const parts = sections()
  const n = parts.reduce((sum, x) => sum + x[1].length, 0)
  const [write, type] = KINDS[kind]
  saveFile('looseleaf-tabs-' + today() + '.' + kind, write(parts), type)
  say('exported ' + many(n))
}

function showMoving(button) {
  const parts = sections()
  const n = parts.reduce((sum, x) => sum + x[1].length, 0)
  const skipped = inView.filter((t) => !reopenable(t) && (!query || haystack(t).includes(query))).length
  const rows = [head(n ? 'export ' + many(n) : 'nothing here to export')]
  if (n) {
    rows.push(
      item('copy links', async () => {
        await navigator.clipboard.writeText(parts.flatMap((x) => x[1]).map((t) => '- ' + mdLink(t)).join('\n'))
        say('copied ' + n + (n === 1 ? ' link' : ' links'))
      }),
      item('text file (.md)', () => exportTabs('md')),
      item('bookmarks file (.html)', () => exportTabs('html')),
      item('spreadsheet (.csv)', () => exportTabs('csv'))
    )
    if (skipped) rows.push(el('div', 'tiphint', 'leaves out ' + skipped + (skipped === 1 ? ' browser page' : ' browser pages')))
  }
  rows.push(el('hr'), item('import links…', pickLinks))
  openUnder('moving', button, rows)
}

// importing: links from a file go on the shelf, so nothing opens until you say so.
// reads what exporting makes, bookmarks from any browser, and any text with links in it
const pickLinks = () => pickFile('.md,.txt,.html,.htm,.csv,.json,text/*', importLinks)

function readPage(text) {
  return [...new DOMParser().parseFromString(text, 'text/html').querySelectorAll('a[href]')]
    .map((a) => ({ url: a.getAttribute('href'), title: a.textContent, tags: (a.getAttribute('tags') || '').split(',') }))
}

function readSheet(text) {
  const first = text.split(/\r?\n/, 1)[0]
  const comma = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0]
  const rows = [[]]
  let cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') { cell += c; i++ }
      else quoted = false
    } else if (c === '"' && !cell) quoted = true
    else if (c === comma) { rows.at(-1).push(cell); cell = '' }
    else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]) }
    else cell += c
  }
  rows.at(-1).push(cell)
  const names = rows[0].map((x) => x.trim().toLowerCase())
  const col = (...any) => names.findIndex((x) => any.includes(x))
  const url = col('address', 'url', 'link'), title = col('title', 'name'), tag = col('tags')
  return rows.map((r) => {
    const u = url >= 0 ? r[url] : r.find((x) => /^https?:/.test(x.trim()))
    const t = title >= 0 ? r[title] : r.find((x) => x && x !== u)
    return { url: u, title: (t || '').replace(/^'(?=[=+\-@])/, ''), tags: tag >= 0 && r[tag] ? r[tag].split(/[\s,]+/) : [] }
  })
}

function readText(text) {
  const out = []
  for (const row of text.split(/\r?\n/)) {
    const links = [...row.matchAll(/(?<!!)\[((?:\\.|[^[\]\\])*)\]\((?:<([^<>]*)>|([^\s()<>]*(?:\([^\s()]*\)[^\s()<>]*)*))[^()]*\)/g)]
    if (links.length) {
      // tags come after the link
      const last = links.at(-1)
      const after = row.slice(last.index + last[0].length).match(/(?<=^|\s)#[\p{L}\p{N}_-]+/gu) || []
      for (const m of links) out.push({ url: m[2] || m[3], title: m[1].replace(/\\([\\[\]])/g, '$1'), tags: m === last ? after : [] })
      continue
    }
    // plain addresses, or "address | title" like onetab writes
    for (const m of row.matchAll(/https?:\/\/[^\s<>"]+/g)) {
      const rest = row.slice(m.index + m[0].length).match(/^ \| (.+)$/)
      out.push({ url: m[0].replace(/[.,;:!?'\]]+$/, ''), title: rest ? rest[1] : '', tags: [] })
    }
  }
  return out
}

async function importLinks(file) {
  if (file.size > 20e6) return say('that file is too big to import')
  const text = (await file.text().catch(() => '')).replace(/^\ufeff/, '')
  const kind = (file.name.match(/\.([a-z]+)$/i) || ['', ''])[1].toLowerCase()
  // one of our own backups knows what to do with itself
  if (kind === 'json') return loadBackup(file)
  const found = kind === 'csv' ? readSheet(text) : /^html?$/.test(kind) || /^\s*<!doctype/i.test(text) ? readPage(text) : readText(text)

  const seen = new Set()
  const links = []
  for (const x of found) {
    const url = plainUrl((x.url || '').trim())
    if (!reopenable({ url }) || seen.has(url)) continue
    seen.add(url)
    links.push({ url, title: flat(x.title).slice(0, 500), tags: [...new Set((x.tags || []).map(cleanTag).filter(Boolean))] })
  }
  if (!links.length) return say("couldn't find any links in that file")

  const name = clip(flat(file.name.replace(/\.[a-z]+$/i, '')) || 'imported', 60)
  const old = shelves.find((x) => sameShelf(x, name, null))
  const shelf = old ? { ...old, items: [...old.items] } : { id: Date.now().toString(36) + '-in', name, items: [] }
  shelf.at = Date.now()
  const have = new Set(shelf.items.map((x) => x.url))
  const added = links.filter((x) => !have.has(x.url))
  shelf.items.push(...added.map(({ url, title }) => ({ url, title, fav: '' })))
  const nextTags = { ...tags }
  const tagged = []
  for (const x of links) {
    const key = keyOf(x.url)
    const fresh = x.tags.filter((tag) => !(nextTags[key] || []).includes(tag))
    if (!fresh.length) continue
    nextTags[key] = [...(nextTags[key] || []), ...fresh].sort()
    tagged.push([key, fresh])
  }
  if (!added.length && !tagged.length) return say('everything in that file is already on the shelf')
  const nextShelves = [shelf, ...shelves.filter((x) => x !== old)]
  try {
    await save({ tags: nextTags, shelves: nextShelves })
  } catch (err) {
    return say("couldn't save those links, so nothing changed")
  }
  tags = nextTags
  shelves = nextShelves
  setShelfCount()
  $('q').value = query = ''
  setView('shelf')
  later()
  say('put ' + added.length + (added.length === 1 ? ' link' : ' links') + ' on the shelf', () => {
    for (const [key, fresh] of tagged) {
      const left = (tags[key] || []).filter((tag) => !fresh.includes(tag))
      if (left.length) tags[key] = left
      else delete tags[key]
    }
    if (tagged.length) saveTags()
    takeOff(shelf.id, added.map((x) => x.url))
    later()
  })
}

// putting tabs away closes them onto a shelf, to open again later.
// a shelf is named after what went on it, and putting more away under that name adds to it.
// each workspace has shelves of its own
const reopenable = (t) => /^(https?|ftp):/.test(t.url || '')
function shelfItem(t) {
  return { url: t.url, title: t.title || '', fav: t.favIconUrl && /^https?:/.test(t.favIconUrl) ? t.favIconUrl : '' }
}
async function putAway(tabs, name) {
  tabs = tabs.filter((t) => !t.pinned && t.id !== selfId && reopenable(t))
  if (!tabs.length) return
  let next = shelves
  const added = []
  const filled = new Map()
  for (const t of tabs) {
    const space = spaces.find((s) => s.id === t.space) || null
    let shelf = filled.get(space)
    if (!shelf) {
      const old = shelves.find((x) => sameShelf(x, name, space))
      shelf = old ? { ...old, items: [...old.items] } : { id: Date.now().toString(36) + '-' + filled.size, name, items: [] }
      if (space) shelf.space = { id: space.id, name: space.name }
      shelf.at = Date.now()
      filled.set(space, shelf)
      next = next.filter((x) => x !== old)
    }
    if (shelf.items.some((x) => x.url === t.url)) continue
    added.push({ id: shelf.id, url: t.url })
    shelf.items.push(shelfItem(t))
  }
  next = [...filled.values(), ...next]
  // the tabs only close once the shelf is saved. if saving fails, nothing closes
  await save({ shelves: next })
  shelves = next
  setShelfCount()
  tabs = await shut(tabs)
  // undoing opens them first, then takes them off the shelf
  say('put away ' + many(tabs.length), async () => {
    const back = await bringBack(tabs)
    for (const shelf of filled.values()) takeOff(shelf.id, added.filter((x) => x.id === shelf.id && back.includes(x.url)).map((x) => x.url))
  })
}

function goTo(t) {
  if (zen) return zen.goTo(t.id)
  return api.tabs.update(t.id, { active: true }).then(() => api.windows.update(t.windowId, { focused: true }))
}

function openMenu(node, px, py) {
  const rule = () => document.createElement('hr')
  const parts = []
  if (node && node.kind !== 'win') doneHinting()
  if (node && node.kind === 'tab') {
    const t = node.tab
    const muted = t.mutedInfo && t.mutedInfo.muted
    parts.push(
      head(t.title || node.host),
      item('go to tab', () => goTo(t)),
      item('reload', () => api.tabs.reload(t.id)),
      item('duplicate', () => api.tabs.duplicate(t.id)),
      item(t.pinned ? 'unpin' : 'pin', async () => {
        await api.tabs.update(t.id, { pinned: !t.pinned })
        if (movable(t)) await zen.moveTo(t.id, t.space)
      }),
      item(muted ? 'unmute' : 'mute', () => api.tabs.update(t.id, { muted: !muted })),
      item('move to a new window', () => api.windows.create({ tabId: t.id })),
      ...(movable(t) && spaces.length > 1 ? [keep('move to a workspace…', () => spacePicker([t]))] : []),
      item('copy link', () => navigator.clipboard.writeText(t.url || ''))
    )
    if (!t.active && !t.discarded) parts.push(item('put to sleep', () => sleepTabs([t])))
    parts.push(keep('tag…', () => tagEditor([t], t.title || node.host)))
    const steps = trail(t)
    if (steps.length > 1) {
      const tabs = steps.map((x) => x.t)
      parts.push(
        rule(),
        item('copy trail · ' + steps.length + ' links', () => navigator.clipboard.writeText(trailText(steps))),
        keep('tag trail…', () => tagEditor(tabs, 'trail · ' + steps.length + ' tabs')),
        item('put trail away', () => putAway(tabs, 'trail from ' + clip(steps[0].t.title || site(steps[0].t.url), 40)))
      )
    }
    parts.push(rule())
    if (!t.pinned && reopenable(t)) parts.push(item('put away', () => putAway([t], site(t.url))))
    parts.push(item('close tab', () => closeTabs([t]), true))
  } else if (node && node.kind === 'site') {
    const tabs = nodes.filter((n) => n.kind === 'tab' && links.some((l) => l.a === node.id && l.b === n.id)).map((n) => n.tab)
    const ids = tabs.map((t) => t.id)
    parts.push(
      head(node.label + ' · ' + ids.length + ' tabs'),
      item('reload all ' + ids.length, () => Promise.all(ids.map((id) => api.tabs.reload(id)))),
      item('put all to sleep', () => sleepTabs(tabs.filter((t) => !t.active))),
      keep('tag all ' + ids.length + '…', () => tagEditor(tabs, node.label + ' · ' + ids.length + ' tabs')),
      item('move all to a new window', async () => {
        const win = await api.windows.create({ tabId: ids[0] })
        if (ids.length > 1) await api.tabs.move(ids.slice(1), { windowId: win.id, index: -1 })
      }),
      ...(tabs.some(movable) && spaces.length > 1 ? [keep('move all to a workspace…', () => spacePicker(tabs))] : []),
      rule(),
      // pinned tabs are never put away
      ...(tabs.some((t) => !t.pinned && reopenable(t)) ? [item('put all away', () => putAway(tabs, node.label))] : []),
      item('close all ' + ids.length + ' tabs', () => closeTabs(tabs), true)
    )
  } else {
    parts.push(item('new tab', () => api.tabs.create({})))
    if (api.sessions) parts.push(item('reopen closed tab', () => api.sessions.restore()))
    parts.push(rule(), keep((autosleep ? '✓ ' : '\u2003') + 'sleep tabs after a week', () => {
      autosleep = !autosleep
      save({ autosleep }).catch(() => {})
      openMenu(node, px, py)
    }))
    parts.push(rule(), item('save a backup', saveBackup), item('load a backup…', pickBackup))
    if (api.sidebarAction && !side) parts.push(item('open in the sidebar', () => api.sidebarAction.open()))
    if (api.sidePanel && !side) parts.push(item('open in the side panel', async () => api.sidePanel.open({ windowId: (await api.tabs.getCurrent()).windowId })))
  }
  if (!menu.contains(document.activeElement)) menuFrom = document.activeElement
  menu.replaceChildren(...parts)
  menu.hidden = false
  menuAt = [px, py]
  placeMenu()
  const firstButton = menu.querySelector('button')
  if (firstButton) firstButton.focus({ preventScroll: true })
}

let menuAt = [0, 0]
function placeMenu() {
  const box = menu.parentElement.getBoundingClientRect()
  menu.style.left = Math.max(8, Math.min(menuAt[0], box.width - menu.offsetWidth - 8)) + 'px'
  menu.style.top = Math.max(8, Math.min(menuAt[1], box.height - menu.offsetHeight - 8)) + 'px'
}

// a menu item that opens something else in the menu instead of closing it
function keep(label, fn) {
  const b = document.createElement('button')
  b.textContent = label
  b.setAttribute('role', 'menuitem')
  b.onclick = (e) => { e.stopPropagation(); fn() }
  return b
}

// tick tags on and off, or type a new one and press enter
function tagEditor(tabs, title, px, py) {
  if (px != null) menuAt = [px, py]
  const render = () => {
    const parts = [head('tags · ' + title)]
    for (const tag of allTags()) {
      const on = tabs.every((t) => tagsOf(t).includes(tag))
      const b = keep((on ? '✓ ' : '\u2003') + '#' + tag, () => { setTag(tabs, tag, !on); render() })
      b.className = 'tagopt' + (on ? ' on' : '')
      if (pastel) b.style.setProperty('--tag', tint(tag))
      parts.push(b)
    }
    const input = document.createElement('input')
    input.className = 'newtag'
    input.placeholder = 'new tag, then enter'
    input.setAttribute('aria-label', 'new tag')
    input.onkeydown = (e) => {
      if (e.key === 'Enter') {
        const tag = cleanTag(input.value)
        if (tag) { setTag(tabs, tag, true); render() }
      }
    }
    parts.push(input)
    if (!menu.contains(document.activeElement)) menuFrom = document.activeElement
    menu.replaceChildren(...parts)
    menu.hidden = false
    placeMenu()
    input.focus({ preventScroll: true })
  }
  render()
}

// the row of tags under the header. click one to see only those tabs
let tagCounts = {}
// which tabs to show, as a sentence. each choice is a word you can press to change it
const FILTERS = { [UNTAGGED]: 'untagged', [DUPES]: 'duplicates', [WEEK]: 'not opened in a week', [MONTH]: 'not opened in a month' }
const filterName = (f) => FILTERS[f] || '#' + f
let openPick = null
const countsBox = $('counts')

function setFilter(next) {
  tagFilter = next
  asking = false
  resettle = true
  refresh()
}

// each one: its choices as [value, name, how many], what's chosen, and what choosing does
const PICKS = {
  scope: {
    label: 'which tabs',
    now: () => scope,
    options: () => [['loose', 'unpinned', scopeCounts.loose], ['pinned', 'pinned', scopeCounts.pinned], ['all', 'all', scopeCounts.all]],
    set: (v) => setScope(v)
  },
  space: {
    label: 'which workspaces',
    now: () => spaceScope,
    options: () => [['here', 'this workspace'], ['all', 'all workspaces']],
    set: (v) => setSpaceScope(v)
  },
  group: {
    label: 'gather tabs by',
    now: () => (bySpace() ? 'space' : groupBy === 'tag' ? 'tag' : 'site'),
    // by workspace is for the list and the library. the graph is already laid out that way
    options: () => [['site', 'site'], ['tag', 'tag'], ...(cardsOrList() && spaces.length > 1 ? [['space', 'workspace']] : [])],
    set: (v) => setGroup(v)
  },
  filter: {
    label: 'filter',
    now: () => tagFilter,
    options: () => {
      const names = allTags().filter((t) => tagCounts[t] || tagFilter === t)
      const tidy = [DUPES, WEEK, MONTH].filter((f) => tagCounts[f])
      return [
        [null, 'everything'],
        ...(tidy.length ? [null, ...tidy.map((f) => [f, filterName(f), tagCounts[f]])] : []),
        ...(names.length ? [null, ...names.map((t) => [t, '#' + t, tagCounts[t] || 0]), [UNTAGGED, 'untagged', tagCounts[UNTAGGED] || 0]] : [])
      ]
    },
    set: setFilter
  }
}

function pickButton(key, word, off) {
  const b = el('button', 'pick' + (off ? ' off' : ''))
  b.append(el('span', 'word', word))
  b.dataset.key = 'pick-' + key
  b.setAttribute('aria-haspopup', 'menu')
  b.setAttribute('aria-expanded', openPick === key)
  b.setAttribute('aria-label', PICKS[key].label + ': ' + word)
  b.onclick = () => (openPick === key ? leaveMenu() : showPick(key, b))
  return b
}

const pickFor = (key) => $('tagbar').querySelector('[data-key="pick-' + key + '"]')

function showPick(key, button) {
  const pick = PICKS[key]
  const now = pick.now()
  closeMenu()
  const parts = pick.options().map((o) => {
    if (!o) return el('hr')
    const [value, name, n] = o
    const b = el('button', 'choice')
    b.append(el('span', 'word', name))
    if (n != null) b.append(el('span', 'n', n))
    b.setAttribute('role', 'menuitemradio')
    b.setAttribute('aria-checked', value === now)
    if (pastel && key === 'filter' && value && !special(value)) b.style.setProperty('--tag', tint(value))
    b.onclick = () => {
      leaveMenu()
      if (value !== now) pick.set(value)
    }
    return b
  })
  // a way in before the first tag exists
  if (key === 'filter' && !allTags().length) parts.push(el('hr'), el('div', 'tiphint', 'right-click a tab to tag it'))
  openUnder(key, button, parts)
}

// open the menu right under a button in the sentence
function openUnder(key, button, parts) {
  closeMenu()
  menuFrom = button
  openPick = key
  button.setAttribute('aria-expanded', true)
  menu.replaceChildren(...parts)
  menu.hidden = false
  menu.scrollTop = 0
  const box = menu.parentElement.getBoundingClientRect()
  const r = button.getBoundingClientRect()
  menuAt = [r.left - box.left, r.bottom - box.top + 6]
  placeMenu()
  const chosen = menu.querySelector('[aria-checked="true"]') || menu.querySelector('button')
  chosen.focus({ preventScroll: true })
}

function drawTagbar() {
  const bar = $('tagbar')
  const parts = []
  const bit = (word, ...rest) => {
    const x = el('span', 'bit')
    if (word) x.append(el('span', '', word))
    x.append(...rest)
    parts.push(x)
  }
  const chosen = (key) => (PICKS[key].options().find((o) => o && o[0] === PICKS[key].now()) || [])[1]
  const shelf = view === 'shelf'
  // the shelf only goes by workspace
  bar.hidden = shelf && spaces.length < 2
  if (shelf) {
    bit('show shelves from', pickButton('space', chosen('space')))
  } else {
    bit('show', pickButton('scope', chosen('scope')), el('span', '', 'tabs'))
    if (spaces.length > 1) bit('in', pickButton('space', chosen('space')))
    if (view !== 'time') bit('by', pickButton('group', chosen('group')))
    if (tagFilter) {
      const x = el('button', 'clear', '×')
      x.dataset.key = 'clear'
      x.title = 'show everything'
      x.setAttribute('aria-label', 'show everything')
      x.onclick = () => { closeMenu(); setFilter(null) }
      bit(special(tagFilter) ? 'that are' : 'tagged', pickButton('filter', filterName(tagFilter)), x)
    } else {
      // duplicates are worth a nudge
      const extra = tagCounts[DUPES] || 0
      bit('', pickButton('filter', '+ filter' + (extra ? ' · ' + extra + ' duplicates' : ''), true))
    }
  }
  // with a filter on, offer to put away what it found, or close it after asking
  const box = el('span', 'act')
  const pins = scope === 'pinned' && !booked ? inView.filter(bookable) : []
  if (booking) box.append(el('span', 'q', 'saving bookmarks…'))
  else if (booked) bookedBar(box)
  else if (pins.length && !asking) {
    const b = el('button', 'do', 'turn ' + (pins.length === 1 ? 'this one' : 'these ' + pins.length) + ' into ' + (pins.length === 1 ? 'a bookmark' : 'bookmarks'))
    b.onclick = () => { closeMenu(); makeBookmarks(pins) }
    box.append(b)
  }
  const away = tagFilter && tagFilter !== DUPES ? closable(inView).filter(reopenable) : []
  if (away.length && !asking) {
    const b = el('button', 'do', 'put away ' + (away.length === 1 ? 'this one' : 'these ' + away.length))
    b.onclick = () => act(() => putAway(away, filterName(tagFilter)))
    box.append(b)
  }
  if (tagFilter === DUPES || tagFilter === WEEK || tagFilter === MONTH) {
    const doomed = closable(inView)
    const what = tagFilter === DUPES ? doomed.length + (doomed.length === 1 ? ' extra copy' : ' extra copies') : 'these ' + doomed.length
    if (doomed.length && !asking) {
      const b = el('button', 'do', 'close ' + what)
      b.onclick = () => { asking = true; drawTagbar() }
      box.append(b)
    } else if (doomed.length) {
      const yes = el('button', 'do yes', 'yes, close ' + doomed.length + (doomed.length === 1 ? ' tab' : ' tabs'))
      const no = el('button', 'do', 'no')
      yes.onclick = () => {
        asking = false
        act(() => closeTabs(doomed, tagFilter !== DUPES))
      }
      no.onclick = () => { asking = false; drawTagbar() }
      box.append(el('span', 'q', 'sure?'), yes, no)
    }
  }
  // with a search on, everything it found can be tagged at once
  const found = query ? inView.filter((t) => haystack(t).includes(query)) : []
  if (found.length && !asking) box.prepend(tagThese(found))
  const end = el('span', 'end')
  end.append(countsBox)
  if (!shelf) {
    const b = el('button', 'pick off', 'import / export')
    b.dataset.key = 'pick-moving'
    b.setAttribute('aria-haspopup', 'menu')
    b.setAttribute('aria-expanded', openPick === 'moving')
    b.onclick = () => (openPick === 'moving' ? leaveMenu() : showMoving(b))
    end.append(b)
  }
  if (box.children.length) end.append(box)
  countsBox.hidden = shelf
  box.hidden = shelf
  parts.push(end)
  // while it's asking, the safe answer gets the focus
  keepPlace(bar, () => bar.replaceChildren(...parts), (all) => (asking ? all[all.length - 1] : pickFor('filter') || all[0]))
}

function tagThese(found) {
  const b = el('button', 'do', 'tag these ' + found.length)
  b.onclick = () => {
    const box = menu.parentElement.getBoundingClientRect()
    const r = b.getBoundingClientRect()
    closeMenu()
    tagEditor(found, '"' + query + '"', r.left - box.left, r.bottom - box.top + 6)
  }
  return b
}

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault()
  const [px, py] = local(e)
  peek.hidden = true
  openMenu(at(px, py), px, py)
})
addEventListener('blur', closeMenu)

// search. / jumps to the box, escape clears it
$('q').addEventListener('input', (e) => {
  query = e.target.value.trim().toLowerCase()
  draw()
  drawList()
  drawTagbar()
})
// enter goes to the first match: the one with a square on the graph, the top row anywhere else
$('q').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing || !query) return
  e.preventDefault()
  if (view === 'graph') {
    const n = firstMatch()
    if (n) act(() => goTo(n.tab))
  } else {
    const go = list.querySelector('.row .go')
    if (go) go.click()
  }
})
addEventListener('keydown', (e) => {
  // keys typed into the tag box belong to it
  if (e.target !== $('q') && e.target.closest && e.target.closest('input')) return
  // leave the browser's own shortcuts alone
  if (e.metaKey || e.ctrlKey || e.altKey) return
  // t over a tab or a website opens its tags
  if (e.key === 't' && document.activeElement !== $('q') && hover && (hover.kind === 'tab' || hover.kind === 'site')) {
    e.preventDefault()
    const tabs = hover.kind === 'tab' ? [hover.tab] : nodes.filter((n) => n.kind === 'tab' && links.some((l) => l.a === hover.id && l.b === n.id)).map((n) => n.tab)
    tagEditor(tabs, hover.kind === 'tab' ? hover.tab.title || hover.host : hover.label, hover.x * k + tx + 12, hover.y * k + ty + 12)
    return
  }
  // 0 puts everything back in view
  if (e.key === '0' && view === 'graph' && document.activeElement !== $('q') && menu.hidden) {
    e.preventDefault()
    reframe()
    return
  }
  // arrow keys walk the graph, enter goes to the tab
  const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (dir && view === 'graph' && document.activeElement !== $('q') && menu.hidden) {
    e.preventDefault()
    step(dir)
    return
  }
  if (e.key === 'Enter' && keyed && hover && document.activeElement !== $('q') && menu.hidden) {
    e.preventDefault()
    if (hover.kind === 'tab') act(() => goTo(hover.tab))
    else openMenu(hover, hover.x * k + tx + 12, hover.y * k + ty + 12)
    return
  }
  if (e.key === '/' && document.activeElement !== $('q')) {
    e.preventDefault()
    $('q').focus()
  }
  // delete or backspace closes the tab under the pointer
  if ((e.key === 'Delete' || e.key === 'Backspace') && document.activeElement !== $('q') && menu.hidden && hover && hover.kind === 'tab') {
    e.preventDefault()
    const t = hover.tab
    act(() => closeTabs([t]))
  }
  if (e.key === 'Escape' && !menu.hidden) {
    closeMenu()
    return
  }
  if (e.key === 'Escape') {
    $('q').value = ''
    query = ''
    if (keyed) { hover = null; keyed = false; peek.hidden = true }
    $('q').blur()
    draw()
    drawList()
    drawTagbar()
  }
})

// the next node in a direction: nearest ahead, preferring ones straight ahead
function step(dir) {
  const start = hover || nodes.find((n) => n.kind === 'tab' && n.tab.active) || nodes.find((n) => n.kind === 'tab')
  if (!start) return
  let best = hover ? null : start
  let score = Infinity
  if (hover) {
    for (const n of nodes) {
      if (n === hover || n.kind === 'win') continue
      if (query && n.kind === 'tab' && !matches(n)) continue
      const dx = n.x - hover.x, dy = n.y - hover.y
      const ahead = dx * dir[0] + dy * dir[1]
      if (ahead <= 1) continue
      const aside = Math.abs(dx * dir[1] - dy * dir[0])
      const s = ahead + aside * 2.5
      if (s < score) { score = s; best = n }
    }
  }
  if (!best) return
  hover = best
  keyed = true
  // keep it on screen
  let sx = best.x * k + tx, sy = best.y * k + ty
  if (sx < 40 || sx > w - 40 || sy < 40 || sy > h - 60) {
    touched = true
    tx += w / 2 - sx
    ty += h / 2 - sy
    sx = w / 2
    sy = h / 2
  }
  draw()
  showPeek(best, sx, sy)
}

// the part of an address after the website, for the list
function path(url) {
  try {
    const u = new URL(url)
    const p = u.pathname + u.search
    return p === '/' ? '' : p
  } catch (err) {
    return ''
  }
}

// list view. the same tabs as rows, grouped by site, biggest groups first. the library shows them as cards
function el(tag, cls, text) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}

// long addresses are cut at the start, which needs right-to-left text. this keeps the slashes in order
const ltr = (text) => (text ? '\u2066' + text + '\u2069' : '')

// a tab as a row, for the list and the timeline
function rowFor(t, where) {
  const row = el('div', 'row' + (t.active ? ' active' : '') + (t.discarded ? ' asleep' : ''))
  const go = el('button', 'go')
  go.title = t.url || ''
  go.dataset.key = 'go' + t.id
  // ▸ marks the tab showing in its window
  go.append(el('span', 'mark', t.active ? '▸' : ''), el('span', 'title', t.title || 'untitled'), el('span', 'path', ltr(where != null ? where : path(t.url))))
  const flags = [...tagsOf(t).map((x) => '#' + x), dupes[sameAs(t)] > 1 && dupes[sameAs(t)] + '×', ago(t), t.pinned && 'pinned', t.mutedInfo && t.mutedInfo.muted && 'muted', t.discarded && 'asleep'].filter(Boolean).join(' · ')
  const notes = el('span', 'flags', flags)
  // the whole thing on hover, in case there are too many tags to fit
  notes.title = flags
  go.append(notes)
  go.onclick = () => act(() => goTo(t))
  const x = el('button', 'x', '×')
  x.dataset.key = 'x' + t.id
  x.setAttribute('aria-label', 'close ' + (t.title || 'tab'))
  x.onclick = () => act(() => closeTabs([t]))
  row.oncontextmenu = (e) => {
    e.preventDefault()
    const box = list.parentElement.getBoundingClientRect()
    openMenu(index['t' + t.id], e.clientX - box.left, e.clientY - box.top)
  }
  row.append(go, x)
  row.tab = t
  return row
}

// moving tabs by hand, in the list or library by workspace. it moves the real tab, so zen's own sidebar changes too
const movable = (t) => zen && t.space && t.space !== 'essentials'

async function moveTabs(tabs, spot, text) {
  const was = []
  for (const t of tabs) {
    const old = await zen.place(t.id, spot).catch(() => null)
    if (old) was.push([t.id, old])
  }
  if (!was.length) return say("couldn't move that")
  // last one first, so each lands back beside the one it was next to
  say(text(was.length), () => act(async () => {
    for (const [id, old] of was.reverse()) await zen.place(id, old).catch(() => {})
  }))
}

// pick a workspace from the menu, for one tab or a whole site
function spacePicker(tabs) {
  tabs = tabs.filter(movable)
  const parts = [head('move ' + many(tabs.length) + ' to')]
  for (const s of spaces) {
    const going = tabs.filter((t) => t.space !== s.id)
    if (going.length) parts.push(item(s.name, () => moveTabs(going, { space: s.id }, (n) => 'moved ' + many(n) + ' to ' + s.name)))
  }
  menu.replaceChildren(...parts)
  placeMenu()
  menu.querySelector('button').focus({ preventScroll: true })
}

// drop a tab beside another one. it joins that tab's folder, and is pinned or not to match
function dropBeside(t, other, after) {
  const s = spaces.find((x) => x.id === other.space)
  const bits = []
  if (other.space !== t.space && s) bits.push('to ' + s.name)
  if (other.folderId !== t.folderId) bits.push(other.folders ? 'into ' + other.folders.at(-1) : 'out of ' + t.folders.at(-1))
  if (other.pinned !== t.pinned) bits.push(other.pinned ? 'and pinned it' : 'and unpinned it')
  return moveTabs([t], { near: other.id, after }, () => ['moved ' + clip(t.title || 'untitled', 40), ...bits].join(' '))
}

const line = $('dropline')
const ghost = $('ghost')
let carry = null

list.addEventListener('pointerdown', (e) => {
  const row = e.target.closest('.row')
  if (e.button || e.pointerType === 'touch' || !row || !row.tab || !bySpace() || !movable(row.tab) || e.target.closest('.x')) return
  carry = { t: row.tab, row, id: e.pointerId, x: e.clientX, y: e.clientY, on: false, spot: null }
})

// where a drop would land: beside the row under the pointer, or at the top of a section
function spotAt(x, y) {
  const under = document.elementFromPoint(x, y)
  const group = under && under.closest('.group')
  if (!group || !list.contains(group)) return null
  const more = under.closest('.more')
  let row = more ? more.previousElementSibling : under.closest('.row')
  let after = !!more
  if (row && !more) {
    const box = row.getBoundingClientRect()
    after = y > box.top + box.height / 2
  } else if (!row && under === group) {
    // a gap in a card, so use the closest row
    const far = (r) => { const b = r.getBoundingClientRect(); return Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom)) }
    row = [...group.querySelectorAll('.row')].sort((a, b) => far(a) - far(b))[0]
    if (row) {
      const box = row.getBoundingClientRect()
      after = y > box.top + box.height / 2
    }
  } else if (!row) {
    const sub = under.closest('.sub')
    row = sub ? sub.nextElementSibling : group.querySelector('.row')
  }
  if (!row) return group.dataset.space ? { space: group.dataset.space, mark: group.lastElementChild, after: true } : null
  if (!row.tab || !movable(row.tab)) return null
  return { row, other: row.tab, mark: row, after }
}

function showSpot() {
  const spot = carry.spot = spotAt(carry.x, carry.y)
  const same = !spot || spot.row === carry.row
  line.hidden = same
  if (same) return
  const box = spot.mark.getBoundingClientRect()
  line.style.left = box.left + 'px'
  line.style.width = box.width + 'px'
  line.style.top = (spot.after ? box.bottom : box.top) - 1 + 'px'
}

// near the top or bottom edge the list scrolls along
function creep() {
  if (!carry || !carry.on) return
  const box = list.getBoundingClientRect()
  const up = box.top + 48 - carry.y, down = carry.y - (box.bottom - 48)
  const by = up > 0 ? -Math.min(up, 48) : down > 0 ? Math.min(down, 48) : 0
  if (by) {
    list.scrollTop += by / 3
    showSpot()
  }
  requestAnimationFrame(creep)
}

addEventListener('pointermove', (e) => {
  if (!carry || e.pointerId !== carry.id) return
  carry.x = e.clientX
  const from = carry.y
  carry.y = e.clientY
  if (!carry.on) {
    carry.far = (carry.far || 0) + Math.abs(e.movementX) + Math.abs(e.clientY - from)
    if (carry.far < 6) return
    carry.on = true
    closeMenu()
    list.setPointerCapture(e.pointerId)
    document.body.classList.add('carrying')
    carry.row.classList.add('carried')
    ghost.textContent = carry.t.title || 'untitled'
    ghost.hidden = false
    requestAnimationFrame(creep)
  }
  ghost.style.transform = `translate(${carry.x + 14}px, ${carry.y + 12}px)`
  showSpot()
})
list.addEventListener('scroll', () => { if (carry && carry.on) showSpot() })

function letGo(drop) {
  if (!carry) return
  const { t, on, spot, row, id } = carry
  carry = null
  if (!on) return
  row.classList.remove('carried')
  document.body.classList.remove('carrying')
  line.hidden = ghost.hidden = true
  if (list.hasPointerCapture(id)) list.releasePointerCapture(id)
  // letting go counts as a click, which would open the tab
  const eat = (e) => { e.stopPropagation(); e.preventDefault() }
  addEventListener('click', eat, { capture: true, once: true })
  setTimeout(() => removeEventListener('click', eat, { capture: true }), 0)
  // anything that changed while you were holding it
  drawList()
  if (!drop || !spot || spot.other && spot.other.id === t.id) return
  act(() => {
    if (spot.other) return dropBeside(t, spot.other, spot.after)
    const s = spaces.find((x) => x.id === spot.space)
    return moveTabs([t], { space: s.id }, () => 'moved ' + clip(t.title || 'untitled', 40) + ' to ' + s.name)
  })
}
addEventListener('pointerup', (e) => { if (carry && e.pointerId === carry.id) letGo(true) })
addEventListener('pointercancel', () => letGo(false))
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !carry || !carry.on) return
  e.preventDefault()
  e.stopPropagation()
  letGo(false)
}, true)

// alt and an arrow moves the tab you're on up or down one
list.addEventListener('keydown', (e) => {
  const row = e.target.closest('.row')
  if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || !row || !row.tab || !bySpace() || !movable(row.tab)) return
  e.preventDefault()
  const rows = [...list.querySelectorAll('.row')].filter((r) => movable(r.tab))
  const up = e.key === 'ArrowUp'
  const next = rows[rows.indexOf(row) + (up ? -1 : 1)]
  if (!next) return
  const a = row.tab, b = next.tab
  // stepping into another folder or workspace lands at its near edge first
  const together = a.space === b.space && a.folderId === b.folderId && a.pinned === b.pinned
  act(() => dropBeside(a, b, up !== together))
})

// a heading for a section. place is the workspace or window it's in, if that needs saying
function groupHead(name, count, hue, fav, place) {
  const head = el('div', 'ghead')
  if (hue) {
    const sw = el('span', 'swatch')
    sw.style.background = hue
    head.append(sw)
  }
  if (fav) {
    const img = el('img')
    img.alt = ''
    img.src = fav
    img.onerror = () => img.replaceWith(el('span', 'noicon'))
    head.append(img)
  } else if (fav !== undefined) {
    head.append(el('span', 'noicon'))
  }
  const title = el('span', 'name', name)
  // on a card the place gets its own line
  if (place) title.append(el('span', 'place', view === 'library' ? place : ' · ' + place))
  head.append(title, el('span', 'n', count))
  return head
}

// the rows views share the list box: grouped like the graph, by time, or the shelf
function drawList() {
  // not while you're holding a tab
  if (view === 'graph' || (carry && carry.on)) return
  const inner = view === 'time' ? timeline() : view === 'shelf' ? shelfView() : grouped()
  const top = list.scrollTop
  keepPlace(list, () => list.replaceChildren(inner), (all, i) => all[Math.min(i, all.length - 1)])
  pack()
  list.scrollTop = top
}

// cards slide up into the space above them, instead of waiting for the tallest one in their row.
// each takes up as many thin 6px rows as it's tall, plus the gap after it
function pack() {
  if (view !== 'library') return
  const cards = [...list.querySelectorAll('.cards > *')]
  for (const c of cards) c.style.minHeight = ''
  const rows = cards.map((c) => Math.ceil((c.offsetHeight + 18) / 6))
  cards.forEach((c, i) => {
    c.style.gridRowEnd = 'span ' + rows[i]
    c.style.minHeight = rows[i] * 6 - 18 + 'px'
  })
}

const cardsOrList = () => view === 'list' || view === 'library'
const bySpace = () => groupBy === 'space' && cardsOrList() && spaces.length > 1

// the library is the list as cards, side by side. a big card shows its first few tabs until you open it up
const openCards = new Set()
// with fewer cards there's room for more in each, and one on its own shows everything
let few = 8
const setFew = (cards) => { few = [Infinity, Infinity, 32, 16][cards] || 8 }
const fits = (key, tabs) => (view !== 'library' || query || openCards.has(key) || tabs.length <= few + 1 ? tabs : tabs.slice(0, few))
function addMore(group, key, tabs) {
  if (view !== 'library' || query || tabs.length <= few + 1) return
  const open = openCards.has(key)
  const b = el('button', 'more', open ? 'show fewer' : tabs.length - few + ' more')
  b.dataset.key = 'more' + key
  b.setAttribute('aria-expanded', open)
  b.onclick = () => openCard(key, !open)
  group.append(b)
  group.dataset.card = key
  if (!open) return
  // an open card takes the whole width. it can also be closed from the top, so there's no scrolling down to do it
  group.classList.add('open')
  const less = el('button', 'less', 'show fewer')
  less.dataset.key = 'less' + key
  less.onclick = b.onclick
  group.querySelector('.ghead .name').after(less)
}
function openCard(key, open) {
  if (open) openCards.add(key)
  else openCards.delete(key)
  drawList()
  const card = [...list.querySelectorAll('.group')].find((g) => g.dataset.card === key)
  if (!card) return
  card.querySelector(open ? '.less' : '.more').focus({ preventScroll: true })
  card.scrollIntoView({ block: open ? 'start' : 'nearest' })
}
const innerBox = () => el('div', view === 'library' ? 'inner cards' : 'inner')

// one section for each workspace, both in the order zen has them, so you can arrange tabs by hand
function workspaces() {
  const inner = innerBox()
  const tabs = inView.filter((t) => !query || haystack(t).includes(query))
  const places = [{ id: 'essentials', name: 'essentials' }, ...spaces, { id: null, name: 'no workspace' }]
  const known = new Set(places.map((p) => p.id))
  setFew(new Set(tabs.map((t) => (known.has(t.space) ? t.space : null))).size)
  for (const p of places) {
    const mine = tabs.filter((t) => (known.has(t.space) ? t.space : null) === p.id)
    // an empty workspace still shows, as somewhere to put things
    const free = !mine.length && !query && !tagFilter && tabs.length && spaceScope !== 'here' && spaces.includes(p)
    if (!mine.length && !free) continue
    const group = el('div', 'group')
    if (movable({ space: p.id })) {
      group.dataset.space = p.id
      group.classList.add('hand')
    }
    group.append(groupHead(p.name, many(mine.length), pastel && tint(p.name)))
    if (free) group.append(el('p', 'free', 'drag a tab here'))
    // folders, and pinned from unpinned, when there's more than one kind
    const kind = (t) => (t.folders ? t.folders.join(' / ') : t.pinned ? 'pinned' : 'unpinned')
    const kinds = p.id !== 'essentials' && new Set(mine.map((t) => (t.folderId || '') + kind(t))).size > 1
    let last = null
    for (const t of fits('space ' + p.id, mine)) {
      const now = (t.folderId || '') + kind(t)
      if (kinds && now !== last) group.append(el('div', 'sub', kind(t)))
      last = now
      group.append(rowFor(t, site(t.url)))
    }
    addMore(group, 'space ' + p.id, mine)
    inner.append(group)
  }
  if (!inner.children.length) inner.append(el('p', 'none', query ? 'no tabs match that search.' : nothing() + '.'))
  return inner
}

// biggest first
const byHost = () => shown.slice().sort((a, b) => b.tabs.length - a.tabs.length || a.host.localeCompare(b.host))

function grouped() {
  if (bySpace()) return workspaces()
  const inner = innerBox()
  // in the library, websites with a single tab share one card at the end
  const alone = []
  const groups = byHost()
  const big = groups.filter((g) => groupBy === 'tag' || g.tabs.length > 1).length
  setFew(big + (big < groups.length ? 1 : 0))
  for (const g of groups) {
    const tabs = g.tabs.filter((t) => !query || haystack(t).includes(query))
    if (!tabs.length) continue
    if (view === 'library' && groupBy !== 'tag' && g.tabs.length === 1) {
      alone.push(tabs[0])
      continue
    }
    const group = el('div', 'group')
    const fav = groupBy === 'site' ? g.tabs.find((t) => t.favIconUrl && !t.favIconUrl.startsWith('chrome:')) : null
    const head = groupHead(g.host, g.tabs.length > 1 ? g.tabs.length + ' tabs' : '', pastel && tint(g.host), groupBy === 'site' ? (fav ? fav.favIconUrl : '') : undefined, g.place)
    if (g.tabs.length > 1) {
      // with a search on, only the rows showing
      const all = el('button', '', tabs.length < g.tabs.length ? 'close these ' + tabs.length : 'close all')
      all.onclick = () => act(() => closeTabs(tabs))
      head.append(all)
      head.oncontextmenu = (e) => {
        e.preventDefault()
        const box = list.parentElement.getBoundingClientRect()
        openMenu(index[g.hub], e.clientX - box.left, e.clientY - box.top)
      }
    }
    group.append(head)
    const key = groupBy + ' ' + g.hub
    for (const t of fits(key, tabs)) group.append(view === 'library' ? rowFor(t, groupBy === 'tag' ? site(t.url) : '') : rowFor(t))
    addMore(group, key, tabs)
    inner.append(group)
  }
  if (alone.length) {
    const group = el('div', 'group')
    group.append(groupHead('on their own', many(alone.length)))
    for (const t of fits('alone', alone)) group.append(rowFor(t, site(t.url)))
    addMore(group, 'alone', alone)
    inner.append(group)
  }
  if (!inner.children.length) inner.append(el('p', 'none', query ? 'no tabs match that search.' : nothing() + '.'))
  return inner
}

// the timeline: the same tabs by when you last looked at them, newest first
function timeBuckets() {
  const midnight = new Date().setHours(0, 0, 0, 0)
  const when = (t) => {
    if (t.active || !t.lastAccessed) return 'open now'
    if (t.lastAccessed >= midnight) return 'today'
    if (t.lastAccessed >= midnight - DAY) return 'yesterday'
    if (t.lastAccessed >= midnight - 6 * DAY) return 'this week'
    if (t.lastAccessed >= midnight - 13 * DAY) return 'last week'
    if (t.lastAccessed >= midnight - 30 * DAY) return 'this month'
    return 'longer ago'
  }
  const order = ['open now', 'today', 'yesterday', 'this week', 'last week', 'this month', 'longer ago']
  const tabs = inView.filter((t) => !query || haystack(t).includes(query)).sort((a, b) => b.active - a.active || (b.lastAccessed || 0) - (a.lastAccessed || 0))
  const buckets = {}
  for (const t of tabs) (buckets[when(t)] = buckets[when(t)] || []).push(t)
  return order.filter((name) => buckets[name]).map((name) => [name, buckets[name]])
}

function timeline() {
  const inner = el('div', 'inner')
  for (const [name, list] of timeBuckets()) {
    const group = el('div', 'group')
    group.append(groupHead(name, list.length + (list.length === 1 ? ' tab' : ' tabs')))
    for (const t of list) group.append(rowFor(t, site(t.url)))
    inner.append(group)
  }
  if (!inner.children.length) inner.append(el('p', 'none', query ? 'no tabs match that search.' : nothing() + '.'))
  return inner
}

// the shelf: everything put away, newest first. open one, open them all, or let it go
// shelves being opened right now, so a second press can't open them twice
const opening = new Set()
let letting = null
function shelfView() {
  const inner = el('div', 'inner')
  const backup = el('div', 'backup')
  const out = el('button', '', 'save a backup')
  out.onclick = saveBackup
  const back = el('button', '', 'load a backup')
  back.onclick = pickBackup
  const links = el('button', '', 'import links')
  links.onclick = pickLinks
  backup.append(links, out, back)
  inner.append(backup)
  const day = (at) => {
    const d = Math.floor((Date.now() - at) / DAY)
    return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 7 ? d + ' days ago' : new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  }
  // with workspaces, shelves sit together in the order zen has them. each one is newest first
  const place = (x) => { const s = spaceOf(x); return s ? spaces.indexOf(s) : spaces.length }
  const showing = openShelves()
    .filter((x) => spaces.length < 2 || spaceScope === 'all' || !x.space || (spaceOf(x) || {}).id === spaceHere)
    .sort((a, b) => place(a) - place(b))
  // a page that won't open stays on the shelf
  for (const shelf of showing) {
    const from = (spaceOf(shelf) || shelf.space || {}).name
    const items = shelf.items.filter((x) => !query || (x.title + ' ' + x.url).toLowerCase().includes(query))
    if (!items.length) continue
    const group = el('div', 'group')
    const head = groupHead(shelf.name, shelf.items.length + (shelf.items.length === 1 ? ' tab · ' : ' tabs · ') + day(shelf.at || 0), pastel && tint(shelf.name), undefined, from)
    if (letting === shelf.id) {
      const yes = el('button', '', 'yes, let go')
      yes.onclick = () => { letting = null; takeOff(shelf.id, shelf.items.map((x) => x.url)) }
      const no = el('button', '', 'no')
      no.onclick = () => { letting = null; drawList() }
      head.append(el('span', 'q', 'sure?'), yes, no)
    } else {
      const open = el('button', '', opening.has(shelf.id) ? 'opening…' : 'open all')
      open.disabled = opening.has(shelf.id)
      open.onclick = async () => {
        opening.add(shelf.id)
        open.disabled = true
        const opened = []
        // a big shelf opens asleep, and each page loads when you go to it
        const asleep = shelf.items.length > 10
        for (const x of shelf.items) if (await reopen(x, shelf, false, asleep)) opened.push(x.url)
        opening.delete(shelf.id)
        takeOff(shelf.id, opened)
      }
      const drop = el('button', '', 'let go')
      drop.onclick = () => { letting = shelf.id; drawList() }
      head.append(open, drop)
    }
    group.append(head)
    for (const x of items) {
      const row = el('div', 'row')
      const go = el('button', 'go')
      go.title = x.url
      go.dataset.key = 'go' + shelf.id + x.url
      go.append(el('span', 'mark', ''), el('span', 'title', x.title || x.url), el('span', 'path', ltr(site(x.url))))
      // opening one takes it off the shelf
      go.onclick = async () => {
        if (await reopen(x, shelf, true)) takeOff(shelf.id, [x.url])
      }
      const drop = el('button', 'x', '×')
      drop.dataset.key = 'x' + shelf.id + x.url
      drop.setAttribute('aria-label', 'take ' + (x.title || 'it') + ' off the shelf')
      drop.onclick = () => takeOff(shelf.id, [x.url])
      row.append(go, drop)
      group.append(row)
    }
    inner.append(group)
  }
  if (inner.children.length === 1) inner.append(el('p', 'none', query ? 'nothing on the shelf matches that search.' : openShelves().length ? 'nothing on the shelf from this workspace.' : 'nothing put away yet. right-click a tab or a website and choose put away.'))
  return inner
}

function setShelfCount() {
  const n = openShelves().reduce((sum, x) => sum + x.items.length, 0)
  $('view-shelf').textContent = n ? 'shelf ' + n : 'shelf'
}

// switching views. the choice is remembered
const VIEWS = ['graph', 'list', 'library', 'time', 'shelf']
function setView(next) {
  if (next !== view) list.scrollTop = 0
  view = next
  canvas.hidden = view !== 'graph'
  $('legend').hidden = view !== 'graph'
  list.hidden = view === 'graph'
  $('empty').hidden = view !== 'graph' || first || inView.length > 0
  showHint()
  // nothing on the graph stays picked, so delete can't close a tab you can't see
  hover = null
  keyed = false
  fitBar()
  peek.hidden = true
  closeMenu()
  for (const v of VIEWS) $('view-' + v).setAttribute('aria-pressed', view === v)
  try { localStorage.setItem('tab-graph-view', view) } catch (err) {}
  drawList()
  drawTagbar()
}

// gather tabs by website, tag or workspace
function setGroup(next) {
  groupBy = next
  try { localStorage.setItem('tab-graph-group', groupBy) } catch (err) {}
  closeMenu()
  resettle = true
  if (!first) refresh()
}
// light or dark, ink or pastel. it follows the computer until you pick light or dark
const darkOutside = matchMedia('(prefers-color-scheme: dark)')
function savedLook() {
  let theme = null, color = null
  try {
    theme = localStorage.getItem('tab-graph-theme')
    color = localStorage.getItem('tab-graph-color')
  } catch (err) {}
  // these used to be called night and paper
  theme = { night: 'dark', paper: 'light' }[theme] || theme
  if (theme !== 'light' && theme !== 'dark') theme = darkOutside.matches ? 'dark' : 'light'
  return [theme, color === 'pastel' ? 'pastel' : 'ink']
}
function keepLook(key, value) {
  try { localStorage.setItem('tab-graph-' + key, value) } catch (err) {}
  setLook(...savedLook())
}
function setLook(theme, color) {
  const root = document.documentElement
  root.dataset.theme = theme
  root.dataset.color = color
  pastel = color === 'pastel'
  for (const t of ['light', 'dark']) $('theme-' + t).setAttribute('aria-pressed', theme === t)
  $('color').setAttribute('aria-pressed', pastel)
  readColors()
  draw()
  drawList()
  drawTagbar()
}
for (const t of ['light', 'dark']) $('theme-' + t).onclick = () => keepLook('theme', t)
$('color').onclick = () => keepLook('color', pastel ? 'ink' : 'pastel')

// loose, pinned or all tabs. remembered too
const SCOPES = ['loose', 'pinned', 'all']
function setScope(next) {
  booked = null
  scope = next
  try { localStorage.setItem('tab-graph-scope', scope) } catch (err) {}
  closeMenu()
  resettle = true
  if (!first) refresh()
}
// this workspace or all of them. only shows in the zen build, when there's more than one
function setSpaceScope(next) {
  booked = null
  spaceScope = next
  try { localStorage.setItem('tab-graph-spaces', spaceScope) } catch (err) {}
  closeMenu()
  resettle = true
  if (!first) refresh()
}

for (const v of VIEWS) $('view-' + v).onclick = () => setView(v)
list.addEventListener('scroll', closeMenu)
addEventListener('pointerdown', (e) => {
  // a box in the sentence opens and closes its own
  if (!menu.hidden && !menu.contains(e.target) && !e.target.closest('.pick')) closeMenu()
})

// reading tabs, and keeping up as they change
let first = true
let timer = 0

// loose tabs (unpinned, on the page) are the everyday ones: not pinned (zen's essentials and folders are pinned)
// and not in a tab group, which is how firefox describes folders. chrome's groups are just tabs, so they stay
const NO_GROUP = -1
const loose = (t) => !t.pinned && (inChrome || t.groupId == null || t.groupId === NO_GROUP)
let scope = 'loose'
let scopeCounts = {}
// what to say when there's nothing to show
const nothing = () => (scope === 'pinned' ? 'no pinned tabs' : scope === 'loose' ? 'no unpinned tabs' : 'no other tabs are open')
let resettle = false

async function refresh() {
  let all = await readTabs()
  // essentials are in every workspace, so they stay
  if (spaces.length > 1 && spaceScope === 'here') all = all.filter((t) => !t.space || t.space === spaceHere || t.space === 'essentials')
  // looseleaf leaves itself out, also when it's open in a tab and the sidebar
  const tabs = all.filter((t) => t.id !== selfId && !(t.url || '').startsWith(ownPage))
  scopeCounts = { loose: tabs.filter(loose).length, pinned: tabs.filter((t) => t.pinned).length, all: tabs.length }
  const scoped = scope === 'all' ? tabs : tabs.filter(scope === 'pinned' ? (t) => t.pinned : loose)
  $('empty').textContent = nothing()
  // count tags among the tabs in view, for the filter menu
  tagCounts = {}
  for (const t of scoped) {
    const tl = tagsOf(t)
    if (!tl.length) tagCounts[UNTAGGED] = (tagCounts[UNTAGGED] || 0) + 1
    for (const tag of tl) tagCounts[tag] = (tagCounts[tag] || 0) + 1
  }
  // pages open more than once, and tabs left alone a while
  dupes = {}
  for (const t of scoped) dupes[sameAs(t)] = (dupes[sameAs(t)] || 0) + 1
  tagCounts[DUPES] = scoped.filter((t) => dupes[sameAs(t)] > 1).length
  tagCounts[WEEK] = scoped.filter((t) => untouched(t, 7)).length
  tagCounts[MONTH] = scoped.filter((t) => untouched(t, 30)).length
  // a filter with nothing left in it falls away
  if (tagFilter && !tagCounts[tagFilter]) { tagFilter = null; asking = false }
  const kept = scoped.filter(passes)
  inView = kept
  setShelfCount()
  showHint()
  build(kept)
  // the header says how many. the rest is there when you point at it
  const detail = $('counts').textContent
  $('counts').textContent = many(kept.length)
  const left = scopeCounts.all - scoped.length
  $('counts').title = detail + (left ? ' · hiding ' + left : '')
  drawTagbar()
  fitBar()
  drawList()
  if (first || resettle || (!fitted && w && nodes.length)) {
    first = false
    resettle = false
    // settle before showing, so the page opens at rest
    settle()
  } else {
    warm(140)
  }
}

function later() {
  clearTimeout(timer)
  timer = setTimeout(refresh, 150)
}

async function start() {
  setLook(...savedLook())
  new ResizeObserver(resize).observe(canvas)
  addEventListener('resize', fitBar)
  document.fonts.ready.then(() => { fitBar(); pack() })
  let wide = 0
  new ResizeObserver(() => {
    if (list.clientWidth === wide) return
    wide = list.clientWidth
    pack()
  }).observe(list)
  darkOutside.addEventListener('change', () => setLook(...savedLook()))
  // the sidebar has no light and dark buttons, so it follows the ones in the tab
  addEventListener('storage', (e) => {
    if (e.key === 'tab-graph-theme' || e.key === 'tab-graph-color') setLook(...savedLook())
  })
  try {
    const me = await api.tabs.getCurrent()
    selfId = me ? me.id : null
  } catch (err) {}
  try {
    const saved = localStorage.getItem('tab-graph-view')
    setView(VIEWS.includes(saved) ? saved : 'graph')
    const by = localStorage.getItem('tab-graph-group')
    if (by === 'tag' || by === 'space') setGroup(by)
    const which = localStorage.getItem('tab-graph-scope')
    if (SCOPES.includes(which)) setScope(which)
    if (localStorage.getItem('tab-graph-spaces') === 'here') setSpaceScope('here')
  } catch (err) {}
  if (side) document.body.classList.add('side')
  await loadSaved()
  setShelfCount()
  await refresh()
  // changes made in another looseleaf tab, or the sidebar, show up here too
  if (store && api.storage.onChanged) {
    api.storage.onChanged.addListener((change) => {
      if (change.tags) tags = change.tags.newValue || {}
      if (change.shelves) { shelves = change.shelves.newValue || []; setShelfCount() }
      if (change.autosleep) autosleep = !!change.autosleep.newValue
      later()
    })
  }
  for (const name of ['onCreated', 'onRemoved', 'onUpdated', 'onActivated', 'onMoved', 'onAttached', 'onDetached', 'onReplaced']) {
    if (api.tabs[name]) api.tabs[name].addListener(later)
  }
  if (zen) zen.onChanged.addListener(later)
}

start()
