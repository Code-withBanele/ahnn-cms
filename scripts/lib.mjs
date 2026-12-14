import fs from 'node:fs'
import path from 'node:path'

export const root = path.resolve(import.meta.dirname, '..')

/** Parses a simple KEY=value file. Values are taken literally after the first "=". */
export function readEnvFile(file) {
  if (!fs.existsSync(file)) return {}
  const env = {}
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue
    const at = line.indexOf('=')
    if (at > 0) env[line.slice(0, at).trim()] = line.slice(at + 1).trim()
  }
  return env
}

/** `npm run setup` targets the local CMS; `npm run setup -- production` the hosted one. */
export function loadTarget() {
  const target = process.argv.includes('production') ? 'production' : 'local'
  const file = path.join(root, `.env.${target}`)
  const env = readEnvFile(file)
  const required = ['PUBLIC_URL', 'SITE_URL', 'ADMIN_EMAIL', 'ADMIN_PASSWORD', 'SITE_API_TOKEN', 'PREVIEW_SECRET']
  const missing = required.filter((key) => !env[key])
  if (missing.length) {
    console.error(`Missing in .env.${target}: ${missing.join(', ')}`)
    console.error(target === 'local' ? 'Run `npm run local` first.' : 'Run `npm run secrets` first.')
    process.exit(1)
  }
  return { ...env, target, url: env.PUBLIC_URL.replace(/\/$/, '') }
}

/** Logs in as the administrator and returns a small REST client. */
export async function connect({ url, ADMIN_EMAIL, ADMIN_PASSWORD }) {
  let token
  async function request(method, route, body) {
    const isForm = body instanceof FormData
    const response = await fetch(url + route, {
      method,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body && !isForm && { 'Content-Type': 'application/json' }),
      },
      body: isForm ? body : body && JSON.stringify(body),
    })
    const text = await response.text()
    let json = null
    try { json = text ? JSON.parse(text) : null } catch { /* non-JSON error page */ }
    if (!response.ok) {
      const reason = json?.errors?.map((e) => e.message).join('; ') || text.slice(0, 300)
      throw new Error(`${method} ${route} failed (${response.status}): ${reason}`)
    }
    return json?.data ?? null
  }
  const session = await request('POST', '/auth/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD })
  token = session.access_token
  return {
    get: (route) => request('GET', route),
    post: (route, body) => request('POST', route, body),
    patch: (route, body) => request('PATCH', route, body),
  }
}

/** True when a singleton has never been saved. */
export const isEmptySingleton = (row) => !row?.id
