// puts the zen build together in build/zen: the same files as the regular one, plus workspaces
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = root + 'build/zen/'
rmSync(out, { recursive: true, force: true })
mkdirSync(out + 'spaces', { recursive: true })

for (const f of ['background.js', 'graph.html', 'graph.css', 'graph.js', 'icon.svg', 'LICENSE', 'icons', 'fonts']) cpSync(root + f, out + f, { recursive: true })
cpSync(root + 'zen/spaces.js', out + 'spaces/api.js')
cpSync(root + 'zen/schema.json', out + 'spaces/schema.json')

const m = JSON.parse(readFileSync(root + 'manifest.json', 'utf8'))
m.name = 'looseleaf for zen'
// its own id, so an update from addons.mozilla.org never swaps it for the regular one
m.browser_specific_settings.gecko.id = 'tab-graph-zen@electrocutelab.com'
m.experiment_apis = {
  zenSpaces: {
    schema: 'spaces/schema.json',
    parent: { scopes: ['addon_parent'], script: 'spaces/api.js', paths: [['zenSpaces']] }
  }
}
writeFileSync(out + 'manifest.json', JSON.stringify(m, null, 2) + '\n')
console.log('ready: build/zen')
