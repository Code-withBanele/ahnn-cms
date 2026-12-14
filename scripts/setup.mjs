// Builds the content model, roles and website account. Safe to run repeatedly:
// it only creates what is missing.
import { connect, loadTarget } from './lib.mjs'
import { aliasFields, collections, editorCanManage, relations, websiteCanRead } from './schema.mjs'

const target = loadTarget()
const cms = await connect(target)
console.log(`Setting up ${target.url}`)

const existing = new Set((await cms.get('/collections')).map((c) => c.collection))
for (const definition of collections({ siteUrl: target.SITE_URL.replace(/\/$/, ''), previewSecret: target.PREVIEW_SECRET })) {
  const { collection: name, fields } = definition
  if (!existing.has(name)) {
    await cms.post('/collections', definition)
    console.log(`  + collection ${name}`)
    continue
  }
  const current = new Map((await cms.get(`/fields/${name}`)).map((f) => [f.field, f]))
  const have = new Set(current.keys())
  // Dropdown choices follow schema.mjs, so new fonts and options reach an existing CMS.
  for (const { field, meta, schema } of fields) {
    const was = current.get(field)
    if (!meta?.options?.choices || !was || JSON.stringify(was.meta?.options?.choices) === JSON.stringify(meta.options.choices)) continue
    await cms.patch(`/fields/${name}/${field}`, { meta: { options: { ...was.meta.options, choices: meta.options.choices } }, schema: { default_value: schema.default_value } })
    console.log(`  ~ choices ${name}.${field}`)
  }
  for (const missing of fields.filter((f) => !have.has(f.field))) {
    await cms.post(`/fields/${name}`, missing)
    console.log(`  + field ${name}.${missing.field}`)
  }
}

const haveRelations = new Set((await cms.get('/relations')).map((r) => `${r.collection}.${r.field}`))
for (const relation of relations) {
  if (haveRelations.has(`${relation.collection}.${relation.field}`)) continue
  await cms.post('/relations', relation)
  console.log(`  + link ${relation.collection}.${relation.field}`)
}
for (const [name, definition] of aliasFields) {
  const have = (await cms.get(`/fields/${name}`)).some((f) => f.field === definition.field)
  if (have) continue
  await cms.post(`/fields/${name}`, definition)
  console.log(`  + field ${name}.${definition.field}`)
}

// ── Access ─────────────────────────────────────────────────────────────────
const everyAction = ['create', 'read', 'update', 'delete']
const allow = (collection, action) => ({ collection, action, fields: ['*'], permissions: null, validation: null, presets: null })

async function ensureRole(name, icon, description, appAccess, rules) {
  const [found] = await cms.get(`/roles?filter[name][_eq]=${encodeURIComponent(name)}`)
  const role = found ?? await cms.post('/roles', { name, icon, description })
  const [policyFound] = await cms.get(`/policies?filter[name][_eq]=${encodeURIComponent(name)}`)
  const policy = policyFound ?? await cms.post('/policies', { name, icon, description, admin_access: false, app_access: appAccess, roles: [{ role: role.id }] })
  const have = new Set((await cms.get(`/permissions?limit=-1&filter[policy][_eq]=${policy.id}`)).map((p) => `${p.collection}.${p.action}`))
  const missing = rules.filter((r) => !have.has(`${r.collection}.${r.action}`))
  if (missing.length) await cms.post('/permissions', missing.map((rule) => ({ ...rule, policy: policy.id })))
  if (!found) console.log(`  + role ${name}`)
  return role
}

await ensureRole('Editor', 'edit_note', 'Writes and publishes. Cannot change the system.', true,
  editorCanManage.flatMap((name) => everyAction.map((action) => allow(name, action))))
const website = await ensureRole('Website', 'public', 'Used by the website API. Not a person.', false,
  [...websiteCanRead.map((name) => allow(name, 'read')), allow('feedback', 'create')])

const email = 'website-api@example.com'
const [account] = await cms.get(`/users?filter[email][_eq]=${email}`)
if (account) await cms.patch(`/users/${account.id}`, { token: target.SITE_API_TOKEN, role: website.id })
else {
  await cms.post('/users', { email, first_name: 'Website', last_name: 'API', role: website.id, status: 'active', token: target.SITE_API_TOKEN })
  console.log('  + website API account')
}

const settings = await cms.get('/settings')
if (!settings.project_name || settings.project_name === 'Directus') {
  await cms.patch('/settings', { project_name: 'AHNN', project_descriptor: 'African Heritage News Network', project_color: '#B85725', project_url: target.SITE_URL })
}
console.log('Setup complete.')
