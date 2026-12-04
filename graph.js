// tab graph. window in the middle, a hub for each site with more than one tab,
// a node for every tab, and a dashed line from a tab to the tab it was opened from

const api = typeof browser !== 'undefined' ? browser : chrome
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
let selfId = null
let shown = []
let alone = 0
let view = 'graph'
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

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
  for (const key of ['bg', 'surface', 'faint', 'ink', 'muted', 'line']) colors[key] = css.getPropertyValue('--' + key).trim()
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

// tags. kept in the extension's own storage, keyed by the page's address without the #part,
// so a tag stays with a page after a restart, and comes back if the page is reopened
const store = api.storage && api.storage.local
let tags = {}
let tagFilter = null
const UNTAGGED = ' untagged'
const keyOf = (url) => (url || '').split('#')[0]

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
  if (tagFilter === DUPES) return (dupes[keyOf(t.url)] || 0) > 1
  if (tagFilter === WEEK) return untouched(t, 7)
  if (tagFilter === MONTH) return untouched(t, 30)
  return tagsOf(t).includes(tagFilter)
}

// what the tidy button would close. never a pinned tab or one that's showing
function closable(tabs) {
  if (tagFilter === DUPES) {
    const groups = {}
    for (const t of tabs) (groups[keyOf(t.url)] = groups[keyOf(t.url)] || []).push(t)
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

async function loadTags() {
  try {
    if (store) tags = (await store.get('tags')).tags || {}
    else tags = JSON.parse(localStorage.getItem('tab-graph-tags') || '{}')
  } catch (err) {
    tags = {}
  }
}

function saveTags() {
  try {
    if (store) store.set({ tags })
    else localStorage.setItem('tab-graph-tags', JSON.stringify(tags))
  } catch (err) {}
}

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
    return u.protocol.replace(':', '')
  } catch (err) {
    return 'new tab'
  }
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

  function add(id, near, spread, props) {
    const prev = old[id]
    const a = angle(id)
    const node = {
      id,
      x: prev ? prev.x : (near ? near.x : 0) + Math.cos(a) * spread,
      y: prev ? prev.y : (near ? near.y : 0) + Math.sin(a) * spread,
      vx: 0, vy: 0,
      ...props
    }
    nodes.push(node)
    index[id] = node
    return node
  }

  const windows = [...new Set(tabs.map((t) => t.windowId))]
  windows.forEach((id, i) => {
    add('w' + id, { x: i * 500, y: 0 }, 0, {
      kind: 'win', r: 9, charge: 60,
      label: windows.length > 1 ? 'window ' + (i + 1) : 'tabs'
    })
  })

  // group each window's tabs by site
  const groups = {}
  for (const t of tabs) {
    const key = t.windowId + ' ' + site(t.url)
    ;(groups[key] = groups[key] || []).push(t)
  }

  let sites = 0
  shown = []
  for (const key in groups) {
    const list = groups[key]
    const win = index['w' + list[0].windowId]
    const host = site(list[0].url)
    let parent = win
    if (list.length > 1) {
      sites += 1
      const fav = list.find((t) => t.favIconUrl)
      parent = add('s' + key, win, 160, { kind: 'site', r: 11, charge: 40, label: host, host, fav: fav && fav.favIconUrl, count: list.length })
      links.push({ a: win.id, b: parent.id, kind: 'spoke', len: 130 + 9 * Math.sqrt(list.length) })
    }
    shown.push({ key, host, tabs: list, hub: list.length > 1 ? 's' + key : null, win: windows.length > 1 ? windows.indexOf(list[0].windowId) + 1 : 0 })
    for (const t of list) {
      const alone = list.length === 1
      add('t' + t.id, parent, alone ? 110 : 40, {
        kind: 'tab', tab: t, alone, host,
        r: alone ? 4.5 : 3.5, charge: alone ? 22 : 12,
        label: alone ? host : ''
      })
      links.push({ a: parent.id, b: 't' + t.id, kind: alone ? 'spoke' : 'leaf', len: alone ? 95 : 26 + 5 * Math.sqrt(list.length) })
    }
  }

  // tabs that were opened from another tab that is still open
  for (const t of tabs) {
    if (t.openerTabId != null && index['t' + t.openerTabId]) {
      links.push({ a: 't' + t.openerTabId, b: 't' + t.id, kind: 'thread', len: 70 })
    }
  }

  alone = nodes.filter((n) => n.alone).length
  const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's')
  $('counts').textContent = [count(tabs.length, 'tab'), count(Object.keys(groups).length, 'site'), count(windows.length, 'window')].join(' · ')
  $('empty').hidden = tabs.length > 0 || view === 'list'
}

function tick() {
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i]
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j]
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
  }
  for (const l of links) {
    const a = index[l.a], b = index[l.b]
    const dx = b.x - a.x, dy = b.y - a.y
    const d = Math.sqrt(dx * dx + dy * dy) || 1
    // opener lines only tug gently so they don't pull sites apart
    const pull = (d - l.len) * (l.kind === 'thread' ? 0.004 : l.kind === 'leaf' ? 0.08 : 0.03)
    const fx = (dx / d) * pull, fy = (dy / d) * pull
    a.vx += fx; a.vy += fy
    b.vx -= fx; b.vy -= fy
  }
  for (const n of nodes) {
    // windows stay put and everything settles around them
    if (n.held || n.kind === 'win') { n.vx = 0; n.vy = 0; continue }
    n.vx -= n.x * 0.002
    n.vy -= n.y * 0.002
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
  const rounds = nodes.length > 300 ? 250 : 400
  for (let i = 0; i < rounds; i++) tick()
  if (w) { fit(); fitted = true } else { fitted = false }
  draw()
}

function fit() {
  if (!nodes.length) return
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const n of nodes) {
    x0 = Math.min(x0, n.x - 60); x1 = Math.max(x1, n.x + 60)
    y0 = Math.min(y0, n.y - 20); y1 = Math.max(y1, n.y + 40)
  }
  k = Math.min((w - 24) / (x1 - x0), (h - 44) / (y1 - y0), 1.6)
  tx = w / 2 - ((x0 + x1) / 2) * k
  ty = h / 2 - 10 - ((y0 + y1) / 2) * k
}

function matches(n) {
  if (!query || n.kind !== 'tab') return false
  return haystack(n.tab).includes(query)
}

// what search looks through: title, address and tags, so "#zines" finds tagged tabs
function haystack(t) {
  return ((t.title || '') + ' ' + (t.url || '') + ' ' + tagsOf(t).map((x) => '#' + x).join(' ')).toLowerCase()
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

  for (const l of links) {
    const a = index[l.a], b = index[l.b]
    // the lines from the middle to one-tab websites only add noise, so they're left out
    if (l.kind === 'spoke' && b.alone) continue
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    if (l.kind === 'thread') {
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

  // labels are departure mono at 11 pixels on screen, the size it was drawn for
  const size = 11 / k
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.lineJoin = 'round'

  for (const n of nodes) {
    const hot = n === hover
    const found = matches(n)
    const faded = query && n.kind === 'tab' && !found
    // tabs left alone for a long time fade, unless that's what you're looking at
    let fade = 1
    if (n.kind === 'tab' && !hot && !found && tagFilter !== WEEK && tagFilter !== MONTH) {
      if (untouched(n.tab, 30)) fade = 0.35
      else if (untouched(n.tab, 7)) fade = 0.6
    }
    ctx.globalAlpha = faded ? 0.25 : fade

    const lit = hot || found
    const hue = pastel && n.host ? tint(n.host) : null

    if (n.kind === 'win') {
      // the middle: a small ink square
      const s = n.r * 1.3
      ctx.fillStyle = colors.ink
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
      }
    }

    // a tagged tab gets a small square at its shoulder, in the tag's colour when pastel is on
    if (n.kind === 'tab') {
      const tl = tagsOf(n.tab)
      if (tl.length) {
        const s = 3.2 * Math.max(thin, 1)
        ctx.fillStyle = pastel ? tint(tl[0]) : colors.ink
        ctx.fillRect(n.x + n.r * 0.7, n.y - n.r * 0.7 - s, s, s)
      }
    }

    // a ring around the tab that's showing in its window
    if (n.kind === 'tab' && n.tab.active) {
      ctx.beginPath()
      ctx.arc(n.x, n.y, n.r + 3, 0, 7)
      ctx.lineWidth = 1 * thin
      ctx.strokeStyle = colors.ink
      ctx.stroke()
    }

    // when there are lots of one-tab websites, their names wait until you zoom in, point at one or search
    const crowded = alone > 25 && k < 1.6
    const text = n.alone && crowded && !hot && !found ? '' : n.label
    if (text) {
      ctx.font = size + 'px ' + family
      ctx.lineWidth = 4 / k
      ctx.strokeStyle = colors.bg
      ctx.fillStyle = lit || n.kind !== 'tab' ? colors.ink : colors.muted
      ctx.strokeText(text, n.x, n.y + n.r + 5 / k)
      ctx.fillText(text, n.x, n.y + n.r + 5 / k)
    }
  }
  ctx.globalAlpha = 1
}

function loop() {
  raf = 0
  if (heat > 0) {
    tick()
    heat -= 1
  }
  draw()
  if (heat > 0) raf = requestAnimationFrame(loop)
}

function warm(amount) {
  if (calm) {
    for (let i = 0; i < amount; i++) tick()
    heat = 0
  } else {
    heat = Math.max(heat, amount)
  }
  if (!raf) raf = requestAnimationFrame(loop)
}

function resize() {
  const box = canvas.getBoundingClientRect()
  if (!box.width || !box.height) return
  w = box.width; h = box.height
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  if (!fitted && nodes.length) { fit(); fitted = true }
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
    sub.textContent = n.count + ' tabs'
  } else {
    title.textContent = n.tab.title || 'untitled'
    const tl = tagsOf(n.tab)
    const extra = [
      ...tl.map((x) => '#' + x),
      dupes[keyOf(n.tab.url)] > 1 && 'open ' + dupes[keyOf(n.tab.url)] + '×',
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
      await api.tabs.remove(node.tab.id)
    } else {
      await api.tabs.update(node.tab.id, { active: true })
      await api.windows.update(node.tab.windowId, { focused: true })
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
  draw()
}, { passive: false })

// the right-click menu. the same things the tab strip lets you do
const menu = $('menu')

function closeMenu() {
  menu.hidden = true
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

function goTo(t) {
  return api.tabs.update(t.id, { active: true }).then(() => api.windows.update(t.windowId, { focused: true }))
}

function openMenu(node, px, py) {
  const rule = () => document.createElement('hr')
  const parts = []
  if (node && node.kind === 'tab') {
    const t = node.tab
    const muted = t.mutedInfo && t.mutedInfo.muted
    parts.push(
      head(t.title || node.host),
      item('go to tab', () => goTo(t)),
      item('reload', () => api.tabs.reload(t.id)),
      item('duplicate', () => api.tabs.duplicate(t.id)),
      item(t.pinned ? 'unpin' : 'pin', () => api.tabs.update(t.id, { pinned: !t.pinned })),
      item(muted ? 'unmute' : 'mute', () => api.tabs.update(t.id, { muted: !muted })),
      item('move to a new window', () => api.windows.create({ tabId: t.id })),
      item('copy link', () => navigator.clipboard.writeText(t.url || ''))
    )
    if (!t.active && !t.discarded) parts.push(item('put to sleep', () => api.tabs.discard(t.id)))
    parts.push(keep('tag…', () => tagEditor([t], t.title || node.host)))
    parts.push(rule(), item('close tab', () => api.tabs.remove(t.id), true))
  } else if (node && node.kind === 'site') {
    const tabs = nodes.filter((n) => n.kind === 'tab' && links.some((l) => l.a === node.id && l.b === n.id)).map((n) => n.tab)
    const ids = tabs.map((t) => t.id)
    parts.push(
      head(node.label + ' · ' + ids.length + ' tabs'),
      item('reload all ' + ids.length, () => Promise.all(ids.map((id) => api.tabs.reload(id)))),
      item('put all to sleep', () => api.tabs.discard(tabs.filter((t) => !t.active).map((t) => t.id))),
      keep('tag all ' + ids.length + '…', () => tagEditor(tabs, node.label + ' · ' + ids.length + ' tabs')),
      item('move all to a new window', async () => {
        const win = await api.windows.create({ tabId: ids[0] })
        if (ids.length > 1) await api.tabs.move(ids.slice(1), { windowId: win.id, index: -1 })
      }),
      rule(),
      item('close all ' + ids.length + ' tabs', () => api.tabs.remove(ids), true)
    )
  } else {
    parts.push(item('new tab', () => api.tabs.create({})))
    if (api.sessions) parts.push(item('reopen closed tab', () => api.sessions.restore()))
  }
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
      if (e.key === 'Escape') closeMenu()
    }
    parts.push(input)
    menu.replaceChildren(...parts)
    menu.hidden = false
    placeMenu()
    input.focus({ preventScroll: true })
  }
  render()
}

// the row of tags under the header. click one to see only those tabs
let tagCounts = {}
function drawTagbar() {
  const bar = $('tagbar')
  const names = allTags()
  const tidy = (tagCounts[DUPES] || 0) + (tagCounts[WEEK] || 0)
  bar.hidden = names.length === 0 && tidy === 0 && !tagFilter
  if (bar.hidden) return
  const chip = (label, value, n) => {
    const b = el('button', 'chip', label)
    b.setAttribute('aria-pressed', tagFilter === value)
    if (n != null) b.append(el('span', 'n', ' ' + n))
    if (pastel && value && !special(value)) b.style.setProperty('--tag', tint(value))
    b.onclick = () => {
      tagFilter = tagFilter === value ? null : value
      asking = false
      resettle = true
      closeMenu()
      refresh()
    }
    return b
  }
  const parts = [chip('everything', null)]
  // tidy: only the ones that have something in them
  const tidyChips = [
    tagCounts[DUPES] && chip('duplicates', DUPES, tagCounts[DUPES]),
    tagCounts[WEEK] && chip('not opened in a week', WEEK, tagCounts[WEEK]),
    tagCounts[MONTH] && chip('in a month', MONTH, tagCounts[MONTH])
  ].filter(Boolean)
  if (tidyChips.length || special(tagFilter) && tagFilter !== UNTAGGED) parts.push(el('span', 'label', 'tidy'), ...tidyChips)
  if (names.length) {
    parts.push(
      el('span', 'label', 'tags'),
      ...names.map((name) => chip('#' + name, name, tagCounts[name] || 0)),
      chip('untagged', UNTAGGED, tagCounts[UNTAGGED] || 0)
    )
  }
  // with a tidy filter on, offer to close what it found, asking first
  if (tagFilter === DUPES || tagFilter === WEEK || tagFilter === MONTH) {
    const doomed = closable(inView)
    if (doomed.length) {
      const what = tagFilter === DUPES ? doomed.length + (doomed.length === 1 ? ' extra copy' : ' extra copies') : 'these ' + doomed.length
      const box = el('span', 'act')
      if (!asking) {
        const b = el('button', 'do', 'close ' + what)
        b.onclick = () => { asking = true; drawTagbar() }
        box.append(b)
      } else {
        const yes = el('button', 'do yes', 'yes, close ' + doomed.length + (doomed.length === 1 ? ' tab' : ' tabs'))
        const no = el('button', 'do', 'no')
        yes.onclick = () => {
          asking = false
          act(() => api.tabs.remove(doomed.map((t) => t.id)))
        }
        no.onclick = () => { asking = false; drawTagbar() }
        box.append(el('span', 'q', 'sure?'), yes, no)
      }
      parts.push(box)
    }
  }
  bar.replaceChildren(...parts)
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
})
addEventListener('keydown', (e) => {
  // keys typed into the tag box belong to it
  if (e.target !== $('q') && e.target.closest && e.target.closest('input')) return
  // t over a tab or a website opens its tags
  if (e.key === 't' && document.activeElement !== $('q') && hover && (hover.kind === 'tab' || hover.kind === 'site')) {
    e.preventDefault()
    const tabs = hover.kind === 'tab' ? [hover.tab] : nodes.filter((n) => n.kind === 'tab' && links.some((l) => l.a === hover.id && l.b === n.id)).map((n) => n.tab)
    tagEditor(tabs, hover.kind === 'tab' ? hover.tab.title || hover.host : hover.label, hover.x * k + tx + 12, hover.y * k + ty + 12)
    return
  }
  if (e.key === '/' && document.activeElement !== $('q')) {
    e.preventDefault()
    $('q').focus()
  }
  // delete or backspace closes the tab under the pointer
  if ((e.key === 'Delete' || e.key === 'Backspace') && document.activeElement !== $('q') && hover && hover.kind === 'tab') {
    e.preventDefault()
    const id = hover.tab.id
    act(() => api.tabs.remove(id))
  }
  if (e.key === 'Escape' && !menu.hidden) {
    closeMenu()
    return
  }
  if (e.key === 'Escape') {
    $('q').value = ''
    query = ''
    $('q').blur()
    draw()
    drawList()
  }
})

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

// list view. the same tabs as rows, grouped by site, biggest groups first
function el(tag, cls, text) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text != null) e.textContent = text
  return e
}

function drawList() {
  if (view !== 'list') return
  const inner = el('div', 'inner')
  const groups = shown.slice().sort((a, b) => b.tabs.length - a.tabs.length || a.host.localeCompare(b.host))
  for (const g of groups) {
    const tabs = g.tabs.filter((t) => !query || haystack(t).includes(query))
    if (!tabs.length) continue
    const group = el('div', 'group')
    const head = el('div', 'ghead')
    if (pastel) {
      const sw = el('span', 'swatch')
      sw.style.background = tint(g.host)
      head.append(sw)
    }
    const fav = g.tabs.find((t) => t.favIconUrl && !t.favIconUrl.startsWith('chrome:'))
    if (fav) {
      const img = el('img')
      img.alt = ''
      img.src = fav.favIconUrl
      img.onerror = () => img.replaceWith(el('span', 'noicon'))
      head.append(img)
    } else {
      head.append(el('span', 'noicon'))
    }
    head.append(el('span', 'name', g.host + (g.win ? ' · window ' + g.win : '')))
    head.append(el('span', 'n', g.tabs.length > 1 ? g.tabs.length + ' tabs' : ''))
    if (g.tabs.length > 1) {
      const all = el('button', '', 'close all')
      const ids = g.tabs.map((t) => t.id)
      all.onclick = () => act(() => api.tabs.remove(ids))
      head.append(all)
      head.oncontextmenu = (e) => {
        e.preventDefault()
        const box = list.parentElement.getBoundingClientRect()
        openMenu(index[g.hub], e.clientX - box.left, e.clientY - box.top)
      }
    }
    group.append(head)
    for (const t of tabs) {
      const row = el('div', 'row' + (t.active ? ' active' : '') + (t.discarded ? ' asleep' : ''))
      const go = el('button', 'go')
      go.title = t.url || ''
      // ▸ marks the tab showing in its window
      go.append(el('span', 'mark', t.active ? '▸' : ''), el('span', 'title', t.title || 'untitled'), el('span', 'path', path(t.url)))
      const flags = [...tagsOf(t).map((x) => '#' + x), dupes[keyOf(t.url)] > 1 && dupes[keyOf(t.url)] + '×', ago(t), t.pinned && 'pinned', t.mutedInfo && t.mutedInfo.muted && 'muted', t.discarded && 'asleep'].filter(Boolean).join(' · ')
      go.append(el('span', 'flags', flags))
      go.onclick = () => act(() => goTo(t))
      const x = el('button', 'x', '×')
      x.setAttribute('aria-label', 'close ' + (t.title || 'tab'))
      x.onclick = () => act(() => api.tabs.remove(t.id))
      row.oncontextmenu = (e) => {
        e.preventDefault()
        const box = list.parentElement.getBoundingClientRect()
        openMenu(index['t' + t.id], e.clientX - box.left, e.clientY - box.top)
      }
      row.append(go, x)
      group.append(row)
    }
    inner.append(group)
  }
  if (!inner.children.length) inner.append(el('p', 'none', query ? 'no tabs match that search.' : 'no other tabs are open.'))
  const top = list.scrollTop
  list.replaceChildren(inner)
  list.scrollTop = top
}

// switching between graph and list. the choice is remembered
function setView(next) {
  view = next
  canvas.hidden = view !== 'graph'
  $('legend').hidden = view !== 'graph'
  list.hidden = view !== 'list'
  if (view === 'list') $('empty').hidden = true
  peek.hidden = true
  closeMenu()
  $('view-graph').setAttribute('aria-pressed', view === 'graph')
  $('view-list').setAttribute('aria-pressed', view === 'list')
  try { localStorage.setItem('tab-graph-view', view) } catch (err) {}
  drawList()
}
// night or paper, ink or pastel. both remembered
function setLook(theme, color) {
  const root = document.documentElement
  root.dataset.theme = theme
  root.dataset.color = color
  pastel = color === 'pastel'
  $('theme').textContent = theme
  $('color').setAttribute('aria-pressed', pastel)
  try {
    localStorage.setItem('tab-graph-theme', theme)
    localStorage.setItem('tab-graph-color', color)
  } catch (err) {}
  readColors()
  draw()
  drawList()
  drawTagbar()
}
$('theme').onclick = () => setLook(document.documentElement.dataset.theme === 'night' ? 'paper' : 'night', document.documentElement.dataset.color)
$('color').onclick = () => setLook(document.documentElement.dataset.theme, pastel ? 'ink' : 'pastel')

// loose tabs or all tabs. remembered too
function setScope(next) {
  scope = next
  $('scope-loose').setAttribute('aria-pressed', scope === 'loose')
  $('scope-all').setAttribute('aria-pressed', scope === 'all')
  try { localStorage.setItem('tab-graph-scope', scope) } catch (err) {}
  closeMenu()
  resettle = true
  if (!first) refresh()
}
$('scope-loose').onclick = () => setScope('loose')
$('scope-all').onclick = () => setScope('all')

$('view-graph').onclick = () => setView('graph')
$('view-list').onclick = () => setView('list')
list.addEventListener('scroll', closeMenu)
addEventListener('pointerdown', (e) => {
  if (!menu.hidden && !menu.contains(e.target)) closeMenu()
})

// reading tabs, and keeping up as they change
let first = true
let timer = 0

// loose tabs are the everyday ones: not pinned (zen's essentials and folders are pinned)
// and not in a tab group, which is how firefox describes folders
const NO_GROUP = -1
const loose = (t) => !t.pinned && (t.groupId == null || t.groupId === NO_GROUP)
let scope = 'loose'
let resettle = false

async function refresh() {
  const all = await api.tabs.query({})
  const tabs = all.filter((t) => t.id !== selfId)
  const scoped = scope === 'all' ? tabs : tabs.filter(loose)
  // count tags among the tabs in view, for the tag row
  tagCounts = {}
  for (const t of scoped) {
    const tl = tagsOf(t)
    if (!tl.length) tagCounts[UNTAGGED] = (tagCounts[UNTAGGED] || 0) + 1
    for (const tag of tl) tagCounts[tag] = (tagCounts[tag] || 0) + 1
  }
  // pages open more than once, and tabs left alone a while
  dupes = {}
  for (const t of scoped) dupes[keyOf(t.url)] = (dupes[keyOf(t.url)] || 0) + 1
  tagCounts[DUPES] = scoped.filter((t) => dupes[keyOf(t.url)] > 1).length
  tagCounts[WEEK] = scoped.filter((t) => untouched(t, 7)).length
  tagCounts[MONTH] = scoped.filter((t) => untouched(t, 30)).length
  if (special(tagFilter) && tagFilter !== UNTAGGED && !tagCounts[tagFilter]) { tagFilter = null; asking = false }
  const kept = scoped.filter(passes)
  inView = kept
  build(kept)
  drawTagbar()
  const names = { [UNTAGGED]: 'untagged', [DUPES]: 'duplicates', [WEEK]: 'not opened in a week', [MONTH]: 'not opened in a month' }
  if (tagFilter) $('counts').textContent += ' · ' + (names[tagFilter] || '#' + tagFilter)
  // say what's being left out, so it's clear the filter is doing something
  const pinned = tabs.filter((t) => t.pinned).length
  const grouped = tabs.filter((t) => !t.pinned && t.groupId != null && t.groupId !== NO_GROUP).length
  if (scope === 'loose' && pinned + grouped > 0) {
    const parts = []
    if (pinned) parts.push(pinned + ' pinned')
    if (grouped) parts.push(grouped + ' in folders')
    $('counts').textContent += ' · hiding ' + parts.join(' and ')
  }
  drawList()
  if (first || resettle) {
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
  readColors()
  new ResizeObserver(resize).observe(canvas)
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readColors(); draw() })
  try {
    const me = await api.tabs.getCurrent()
    selfId = me ? me.id : null
  } catch (err) {}
  try {
    if (localStorage.getItem('tab-graph-view') === 'list') setView('list')
    setLook(localStorage.getItem('tab-graph-theme') === 'paper' ? 'paper' : 'night', localStorage.getItem('tab-graph-color') === 'pastel' ? 'pastel' : 'ink')
    if (localStorage.getItem('tab-graph-scope') === 'all') setScope('all')
  } catch (err) {}
  await loadTags()
  await refresh()
  // tags changed in another tab graph tab show up here too
  if (store && api.storage.onChanged) {
    api.storage.onChanged.addListener((change) => {
      if (change.tags) { tags = change.tags.newValue || {}; later() }
    })
  }
  for (const name of ['onCreated', 'onRemoved', 'onUpdated', 'onActivated', 'onAttached', 'onDetached', 'onReplaced']) {
    if (api.tabs[name]) api.tabs[name].addListener(later)
  }
}

start()
