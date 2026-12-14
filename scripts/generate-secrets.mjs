// Writes .env.production once, with strong random secrets.
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { root } from './lib.mjs'

const file = path.join(root, '.env.production')
if (fs.existsSync(file)) {
  console.error('.env.production already exists. Not overwriting it: changing SECRET would break a live CMS.')
  process.exit(1)
}
const secret = () => randomBytes(32).toString('hex')
let env = fs.readFileSync(path.join(root, '.env.example'), 'utf8')
for (const key of ['SECRET', 'SITE_API_TOKEN', 'PREVIEW_SECRET']) env = env.replace(new RegExp(`^${key}=$`, 'm'), `${key}=${secret()}`)
env = env.replace(/^ADMIN_PASSWORD=$/m, `ADMIN_PASSWORD=${randomBytes(18).toString('base64url')}`)
fs.writeFileSync(file, env, { mode: 0o600 })
console.log('Created .env.production. Fill in ADMIN_EMAIL, the two addresses and the R2 values. Keep this file private.')
