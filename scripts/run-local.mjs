// Runs the real Directus on this computer with SQLite. No Docker needed.
import { spawnSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { readEnvFile, root } from './lib.mjs'

const file = path.join(root, '.env.local')
if (!fs.existsSync(file)) {
  const secret = () => randomBytes(32).toString('hex')
  fs.writeFileSync(file, `# Local development only.
SECRET=${secret()}
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=${randomBytes(12).toString('base64url')}
PUBLIC_URL=http://localhost:8056
PORT=8056
SITE_URL=http://localhost:8443
SITE_API_TOKEN=${secret()}
PREVIEW_SECRET=${secret()}
CONTENT_SECURITY_POLICY_DIRECTIVES__IMG_SRC=array:'self',data:,blob:,https://images.unsplash.com
CONTENT_SECURITY_POLICY_DIRECTIVES__FRAME_SRC=array:'self',http://localhost:8443
`)
}
fs.mkdirSync(path.join(root, 'data/uploads'), { recursive: true })
const local = readEnvFile(file)
const env = {
  ...process.env,
  ...local,
  DB_CLIENT: 'sqlite3',
  DB_FILENAME: path.join(root, 'data/local.db'),
  STORAGE_LOCATIONS: 'local',
  STORAGE_LOCAL_DRIVER: 'local',
  STORAGE_LOCAL_ROOT: path.join(root, 'data/uploads'),
}
const cli = path.join(root, 'node_modules/directus/cli.js')
const bootstrap = spawnSync(process.execPath, [cli, 'bootstrap'], { cwd: root, env, stdio: 'inherit' })
if (bootstrap.status !== 0) process.exit(bootstrap.status ?? 1)
console.log(`\nCMS: ${local.PUBLIC_URL}   Sign in as ${local.ADMIN_EMAIL} (password is in .env.local)\n`)
const server = spawn(process.execPath, [cli, 'start'], { cwd: root, env, stdio: 'inherit' })
server.on('exit', (code) => process.exit(code ?? 0))
