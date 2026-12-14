// Loads the existing AHNN articles, images and settings from ./seed.
// Safe to run repeatedly: anything already in the CMS is left untouched.
import fs from 'node:fs'
import path from 'node:path'
import { connect, isEmptySingleton, loadTarget, root } from './lib.mjs'

const cms = await connect(loadTarget())
const read = (file) => JSON.parse(fs.readFileSync(path.join(root, 'seed', file), 'utf8'))
const content = read('content.json')
const site = read('site.json')
const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' }

for (const file of content.files) {
  if ((await cms.get(`/files?filter[id][_eq]=${file.id}&fields=id`)).length) continue
  const form = new FormData() // field order matters: details first, file last
  form.append('id', file.id)
  form.append('title', file.title)
  if (file.description) form.append('description', file.description)
  form.append('file', new Blob([fs.readFileSync(path.join(root, 'seed/images', file.name))], { type: mime[path.extname(file.name)] }), file.name)
  await cms.post('/files', form)
  console.log(`  + image ${file.name}`)
}

/** Creates rows that do not exist yet and returns a key → id map of all of them. */
async function seedRows(collection, rows, key = 'slug') {
  const load = async () => new Map((await cms.get(`/items/${collection}?limit=-1&fields=id,${key}`)).map((r) => [r[key], r.id]))
  const have = await load()
  const missing = rows.filter((row) => !have.has(row[key]))
  for (const row of missing) await cms.post(`/items/${collection}`, row)
  console.log(`  ${collection}: ${missing.length} added, ${rows.length - missing.length} already there`)
  return { ids: await load(), added: new Set(missing.map((row) => row[key])) }
}

const team = new Map(site.authors.map((a) => [a.slug, a]))
const authorRows = [...content.authors.map((a) => ({ ...a, ...team.get(a.slug) })), ...site.authors.filter((a) => !content.authors.some((b) => b.slug === a.slug))]
const categories = await seedRows('categories', content.categories)
const authors = await seedRows('authors', authorRows)
const series = await seedRows('series', content.series)
const articles = await seedRows('articles', content.articles.map(({ related, category, author, series: part, ...article }) => ({
  ...article,
  category: categories.ids.get(category),
  author: authors.ids.get(author),
  series: part ? series.ids.get(part) : null,
})))
for (const article of content.articles.filter((a) => a.related.length && articles.added.has(a.slug))) {
  const links = article.related.map((slug) => articles.ids.get(slug)).filter(Boolean)
  for (const [index, related] of links.entries()) {
    await cms.post('/items/articles_related', { articles_id: articles.ids.get(article.slug), related_articles_id: related, sort: index + 1 })
  }
}
await seedRows('pages', site.pages)
await seedRows('redirects', site.redirects, 'from')
if (!(await cms.get('/items/navigation?limit=1')).length) {
  for (const [index, item] of site.navigation.entries()) await cms.post('/items/navigation', { ...item, sort: index + 1 })
}
const themes = await seedRows('themes', site.themes, 'name')
if (isEmptySingleton(await cms.get('/items/site_settings'))) {
  await cms.patch('/items/site_settings', { ...site.settings, active_theme: themes.ids.get(site.themes[0].name) })
}
if (isEmptySingleton(await cms.get('/items/homepage'))) {
  await cms.patch('/items/homepage', { ...site.homepage, hero_series: series.ids.get('manona-trilogy') })
}
console.log('Content loaded.')
