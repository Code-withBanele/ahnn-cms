// Saves all content as dated JSON in ./backups. Image files stay in R2.
import fs from 'node:fs'
import path from 'node:path'
import { connect, loadTarget, root } from './lib.mjs'
import { editorCanManage } from './schema.mjs'

const target = loadTarget()
const cms = await connect(target)
const folder = path.join(root, 'backups', `${target.target}-${new Date().toISOString().replace(/[:.]/g, '-')}`)
fs.mkdirSync(folder, { recursive: true })
for (const name of editorCanManage) {
  const route = name.startsWith('directus_') ? `/${name.slice(9)}` : `/items/${name}`
  const rows = await cms.get(`${route}?limit=-1`)
  fs.writeFileSync(path.join(folder, `${name}.json`), JSON.stringify(rows, null, 2))
}
console.log(`Saved to ${folder}`)
