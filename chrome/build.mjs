// puts the chrome build together in build/chrome: the same files as the regular one, with a manifest chrome understands
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = root + 'build/chrome/'
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

for (const f of ['background.js', 'graph.html', 'graph.css', 'graph.js', 'icon.svg', 'LICENSE', 'icons', 'fonts']) cpSync(root + f, out + f, { recursive: true })

const m = JSON.parse(readFileSync(root + 'manifest.json', 'utf8'))
delete m.browser_specific_settings
// the store uses this as the summary. 132 characters at most
m.description = 'See your open tabs as a graph, list or timeline. Close duplicates, add tags, and save tabs for later. Nothing leaves your browser.'
// chrome calls its sidebar the side panel
delete m.sidebar_action
m.permissions.push('sidePanel')
m.side_panel = { default_path: 'graph.html?side' }
m.background = { service_worker: 'background.js' }
// the first version that says when a tab was last opened
m.minimum_chrome_version = '121'
writeFileSync(out + 'manifest.json', JSON.stringify(m, null, 2) + '\n')
console.log('ready: build/chrome')
