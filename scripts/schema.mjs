// The content model. Every collection, field and relationship editors see.
// `setup.mjs` creates whatever is missing and never alters what already exists.

const COLOURS = { white: '#FFFFFF' }
const half = { width: 'half' }

// ── Field builders ─────────────────────────────────────────────────────────
const field = (name, type, meta = {}, schema = {}) => ({ field: name, type, meta: { width: 'full', ...meta }, schema })
const text = (name, meta = {}, schema) => field(name, 'string', { interface: 'input', options: { trim: true, ...meta.options }, ...omit(meta, 'options') }, schema)
const longText = (name, meta = {}) => field(name, 'text', { interface: 'input-multiline', ...meta })
const toggle = (name, value, meta = {}) => field(name, 'boolean', { interface: 'boolean', special: ['cast-boolean'], ...meta }, { default_value: value, is_nullable: false })
const number = (name, meta = {}, schema = {}) => field(name, 'integer', { interface: 'input', ...meta }, schema)
const choice = (name, choices, value, meta = {}) => field(name, 'string', { interface: 'select-dropdown', options: { choices }, ...meta }, { default_value: value })
const slug = (meta = {}) => text('slug', { required: true, options: { slug: true, trim: true }, note: 'The web address. Avoid changing it after publishing.', ...meta }, { is_unique: true, is_nullable: false })
const image = (name, meta = {}) => field(name, 'uuid', { interface: 'file-image', special: ['file'], ...meta })
const link = (name, template, meta = {}) => field(name, 'uuid', { interface: 'select-dropdown-m2o', special: ['m2o'], options: { template }, display: 'related-values', display_options: { template }, ...meta })
const colour = (name, value, note) => text(name, { interface: 'select-color', note, ...half }, { default_value: value })
const divider = (name, title) => ({ field: name, type: 'alias', meta: { interface: 'presentation-divider', special: ['alias', 'no-data'], options: { title }, width: 'full' } })
const blocks = (name, meta = {}) => field(name, 'json', {
  interface: 'input-block-editor',
  special: ['cast-json'],
  options: { placeholder: 'Write or paste the story here…', tools: ['header', 'nestedlist', 'image', 'paragraph', 'quote', 'delimiter', 'underline'] },
  ...meta,
})
function omit(object, key) { const { [key]: _, ...rest } = object; return rest }

const id = { field: 'id', type: 'uuid', meta: { hidden: true, readonly: true, interface: 'input', special: ['uuid'] }, schema: { is_primary_key: true } }
const autoId = { field: 'id', type: 'integer', meta: { hidden: true }, schema: { is_primary_key: true, has_auto_increment: true } }
const sort = number('sort', { hidden: true })
const stamp = (name, special, label) => field(name, 'timestamp', { interface: 'datetime', special: [special], readonly: true, hidden: name === 'date_created', display: 'datetime', display_options: { relative: true }, ...half, note: label })
const person = (name, special) => field(name, 'uuid', { interface: 'select-dropdown-m2o', special: [special], readonly: true, options: { template: '{{first_name}} {{last_name}}' }, display: 'user', ...half })
const audit = [
  stamp('date_created', 'date-created'),
  person('user_created', 'user-created'),
  stamp('date_updated', 'date-updated', 'Last saved'),
  person('user_updated', 'user-updated'),
]
const seo = [
  divider('seo_divider', 'Search and sharing (optional)'),
  text('seo_title', { note: 'Leave blank to use the title.', ...half }),
  image('social_image', { note: 'Leave blank to use the main image.', ...half }),
  longText('seo_description', { note: 'About 150 characters. Leave blank to use the summary.' }),
]
const heroFields = [
  image('hero_image', { note: 'At least 1600px wide.', ...half }),
  text('hero_alt', { note: 'Describe the image for readers who cannot see it.', ...half }),
  text('hero_image_url', { note: 'Only for images hosted elsewhere. Ignored when an image is uploaded.' }),
]

export const statuses = [
  { text: 'Draft', value: 'draft', color: '#A2B5CD' },
  { text: 'Coming soon', value: 'coming_soon', color: '#FFC23B' },
  { text: 'Published', value: 'published', color: '#2ECDA7' },
  { text: 'Archived', value: 'archived', color: '#A2A2A2' },
]
const headingFonts = ['DM Serif Display', 'Newsreader', 'Playfair Display', 'Libre Baskerville', 'Lora', 'Source Serif 4', 'Merriweather']
const storyFonts = ['Inter', 'Newsreader', 'Source Serif 4', 'Lora', 'Merriweather']
const bodyFonts = ['Inter', 'Source Sans 3', 'Work Sans', 'IBM Plex Sans', 'Lora', 'Source Serif 4']
const fontChoices = (names) => names.map((name) => ({ text: name, value: name }))

const palette = (prefix, v) => [
  colour(`${prefix}_background`, v.background, 'Page background'),
  colour(`${prefix}_surface`, v.surface, 'Panels'),
  colour(`${prefix}_text`, v.text, 'Headlines and body text'),
  colour(`${prefix}_muted`, v.muted, 'Secondary text'),
  colour(`${prefix}_border`, v.border, 'Lines'),
  colour(`${prefix}_accent`, v.accent, 'Links and highlights'),
  colour(`${prefix}_inverse`, v.inverse, 'Dark bands'),
]

// ── Collections ────────────────────────────────────────────────────────────
const collection = (name, icon, note, meta, fields) => ({ collection: name, meta: { icon, note, ...meta }, schema: {}, fields })
const singleton = (name, icon, note, meta, fields) => collection(name, icon, note, { singleton: true, ...meta }, [autoId, ...fields])

export const collections = ({ siteUrl, previewSecret }) => [
  collection('articles', 'article', 'Stories and essays', {
    sort: 1,
    display_template: '{{title}}',
    archive_field: 'status', archive_value: 'archived', unarchive_value: 'draft',
    preview_url: `${siteUrl}/preview/{{slug}}?token=${previewSecret}`,
  }, [
    id,
    choice('status', statuses, 'draft', {
      ...half, required: true, display: 'labels',
      display_options: { showAsDot: true, choices: statuses.map((s) => ({ text: s.text, value: s.value, color: s.color, foreground: COLOURS.white, background: s.color })) },
      note: 'Coming soon shows the title only, never the story.',
    }),
    field('published_at', 'timestamp', {
      interface: 'datetime', display: 'datetime', ...half,
      note: 'Needed to publish. A future date schedules the story.',
      conditions: [{ name: 'Required when published', rule: { _and: [{ status: { _eq: 'published' } }] }, required: true }],
    }),
    text('title', { required: true }, { is_nullable: false }),
    slug(),
    text('subtitle'),
    longText('excerpt', { note: 'One or two sentences, shown in lists and under the headline.' }),
    link('category', '{{name}}', { ...half, required: true }),
    link('author', '{{name}}', { ...half, required: true }),
    toggle('featured', false, { ...half, note: 'Show in Featured on the home page.' }),
    number('reading_minutes', { ...half, note: 'Leave blank to calculate it.' }),
    link('series', '{{title}}', half),
    number('series_position', { ...half, note: 'Part number within the series.' }),
    ...heroFields,
    blocks('content'),
    ...seo,
    divider('record_divider', 'Record'),
    ...audit,
  ]),
  collection('categories', 'category', 'Subjects', { sort: 2, sort_field: 'sort', display_template: '{{name}}' }, [
    id, sort, text('name', { required: true }, { is_nullable: false }), slug(), longText('description'),
  ]),
  collection('authors', 'person', 'Writers and founders', { sort: 3, sort_field: 'sort', display_template: '{{name}}' }, [
    id, sort,
    text('name', { required: true, ...half }, { is_nullable: false }),
    slug({ ...half }),
    text('role_title', { ...half, note: 'For example: Founder & Chairman' }),
    toggle('show_in_team', false, { ...half, note: 'List on the About page.' }),
    image('photo', half),
    longText('bio', { note: 'Leave an empty line between paragraphs.' }),
  ]),
  collection('series', 'library_books', 'Multi-part stories', { sort: 4, sort_field: 'sort', display_template: '{{title}}' }, [
    id, sort,
    text('title', { required: true }, { is_nullable: false }),
    slug(),
    longText('description'),
    ...heroFields,
  ]),
  collection('pages', 'description', 'About, Privacy and other standing pages', { sort: 5, display_template: '{{title}}' }, [
    id,
    choice('status', statuses.filter((s) => s.value !== 'coming_soon'), 'draft', { ...half, required: true }),
    choice('layout', [{ text: 'Standard', value: 'standard' }, { text: 'Feature (large heading)', value: 'feature' }], 'standard', half),
    text('title', { required: true }, { is_nullable: false }),
    slug(),
    text('eyebrow', { ...half, note: 'Small label above the title.' }),
    text('tagline', half),
    longText('lead', { note: 'Large opening paragraph (Feature layout).' }),
    blocks('content'),
    toggle('show_team', false, { ...half, note: 'Adds the authors marked “Show in team”.' }),
    text('team_intro', half),
    ...seo,
    ...audit,
  ]),
  collection('navigation', 'menu', 'Header and footer links', { sort: 6, sort_field: 'sort', display_template: '{{label}} ({{location}})' }, [
    id, sort,
    text('label', { required: true, ...half }, { is_nullable: false }),
    text('url', { required: true, ...half, note: 'For example /about or https://example.org' }, { is_nullable: false }),
    choice('location', [{ text: 'Header', value: 'header' }, { text: 'Footer', value: 'footer' }, { text: 'Footer, bottom row', value: 'legal' }], 'header', { ...half, required: true }),
    toggle('enabled', true, half),
  ]),
  singleton('homepage', 'home', 'What the home page shows', { sort: 7 }, [
    divider('hero_divider', 'Lead story'),
    choice('hero_type', [{ text: 'Newest article', value: 'latest' }, { text: 'A chosen article', value: 'article' }, { text: 'A series', value: 'series' }, { text: 'None', value: 'none' }], 'latest', half),
    text('hero_label', { ...half, note: 'Small label above the headline. Usually blank.' }),
    link('hero_article', '{{title}}', { ...half, note: 'Used when the lead is a chosen article.' }),
    link('hero_series', '{{title}}', { ...half, note: 'Used as the lead, or in the series band below.' }),
    divider('sections_divider', 'Sections'),
    toggle('show_featured', true, half), text('featured_heading', half, { default_value: 'Featured' }),
    number('featured_count', half, { default_value: 2 }), number('recent_count', half, { default_value: 5 }),
    toggle('show_recent', true, half), text('recent_heading', half, { default_value: 'Recent' }),
    toggle('show_series', true, half), text('series_heading', half, { default_value: 'The Series' }),
    toggle('show_categories', true, { ...half, note: 'Remaining stories, grouped by category.' }), text('categories_heading', half, { default_value: 'More in' }),
  ]),
  collection('themes', 'palette', 'Colours and fonts. Choose the live one in Site settings.', { sort: 8, display_template: '{{name}}' }, [
    id,
    text('name', { required: true }, { is_nullable: false }),
    choice('heading_font', fontChoices(headingFonts), headingFonts[0], half),
    choice('body_font', fontChoices(bodyFonts), bodyFonts[0], { ...half, note: 'Menus, labels and summaries.' }),
    choice('story_font', fontChoices(storyFonts), storyFonts[0], { ...half, note: 'The text of articles.' }),
    divider('light_divider', 'Light mode'),
    ...palette('light', { background: '#F7F4EE', surface: '#EFECE4', text: '#1C1915', muted: '#6B6257', border: '#DDD8CE', accent: '#B85725', inverse: '#1C1915' }),
    divider('dark_divider', 'Dark mode'),
    ...palette('dark', { background: '#171513', surface: '#24211E', text: '#F7F4EE', muted: '#BDB4A8', border: '#4A433C', accent: '#B85725', inverse: '#0E0D0C' }),
  ]),
  singleton('site_settings', 'tune', 'Name, theme, social links and search visibility', { sort: 9 }, [
    text('site_name', { required: true, ...half }),
    text('short_name', half),
    link('active_theme', '{{name}}', { ...half, note: 'The theme readers see.' }),
    image('logo', { ...half, note: 'Leave blank to keep the built-in logo.' }),
    longText('description', { note: 'Used in the footer and in search results.' }),
    image('social_image', { ...half, note: 'Default picture when a page is shared.' }),
    toggle('search_indexing', false, { ...half, note: 'Turn on at launch so Google can list the site.' }),
    field('social_links', 'json', {
      interface: 'list', special: ['cast-json'],
      options: {
        template: '{{label}}',
        fields: [
          { field: 'label', name: 'Name', type: 'string', meta: { interface: 'input', width: 'half' } },
          { field: 'url', name: 'Link', type: 'string', meta: { interface: 'input', width: 'half' } },
        ],
      },
    }),
  ]),
  collection('redirects', 'alt_route', 'Send old addresses to new ones', { sort: 10, display_template: '{{from}} → {{to}}' }, [
    id,
    text('from', { required: true, ...half, note: 'For example /articles/old-name' }, { is_unique: true, is_nullable: false }),
    text('to', { required: true, ...half, note: 'For example /articles/new-name' }, { is_nullable: false }),
  ]),
  collection('feedback', 'mail', 'Messages from readers', { sort: 11, display_template: '{{type}}: {{message}}' }, [
    id,
    choice('status', [{ text: 'New', value: 'new' }, { text: 'Answered', value: 'answered' }, { text: 'Closed', value: 'closed' }], 'new', half),
    text('type', { ...half, readonly: true }),
    longText('message', { readonly: true }),
    text('email', { ...half, readonly: true }),
    stamp('date_created', 'date-created'),
  ]),
  collection('articles_related', 'link', null, { hidden: true }, [
    autoId, field('articles_id', 'uuid', { hidden: true }), field('related_articles_id', 'uuid', { hidden: true }), sort,
  ]),
]

// ── Reverse-side fields ────────────────────────────────────────────────────
export const aliasFields = [
  ['articles', { field: 'related_articles', type: 'alias', meta: { interface: 'list-m2m', special: ['m2m'], options: { template: '{{related_articles_id.title}}' }, width: 'full', note: 'Shown under the story.' } }],
  ['series', { field: 'articles', type: 'alias', meta: { interface: 'list-o2m', special: ['o2m'], options: { template: '{{title}}' }, width: 'full', note: 'Drag to set the order of parts.' } }],
]

// ── Relationships ──────────────────────────────────────────────────────────
const manyToOne = (collectionName, fieldName, related, meta = {}) => ({
  collection: collectionName, field: fieldName, related_collection: related, meta, schema: { on_delete: 'SET NULL' },
})
export const relations = [
  manyToOne('articles', 'category', 'categories'),
  manyToOne('articles', 'author', 'authors'),
  manyToOne('articles', 'series', 'series', { one_field: 'articles', sort_field: 'series_position' }),
  ...['articles', 'series'].map((c) => manyToOne(c, 'hero_image', 'directus_files')),
  ...['articles', 'pages', 'site_settings'].map((c) => manyToOne(c, 'social_image', 'directus_files')),
  manyToOne('authors', 'photo', 'directus_files'),
  manyToOne('site_settings', 'logo', 'directus_files'),
  manyToOne('site_settings', 'active_theme', 'themes'),
  manyToOne('homepage', 'hero_series', 'series'),
  manyToOne('homepage', 'hero_article', 'articles'),
  ...['articles', 'pages'].flatMap((c) => ['user_created', 'user_updated'].map((f) => ({
    collection: c, field: f, related_collection: 'directus_users', meta: {}, schema: { on_delete: 'NO ACTION' },
  }))),
  { collection: 'articles_related', field: 'articles_id', related_collection: 'articles', meta: { one_field: 'related_articles', junction_field: 'related_articles_id', sort_field: 'sort' }, schema: { on_delete: 'CASCADE' } },
  { collection: 'articles_related', field: 'related_articles_id', related_collection: 'articles', meta: { junction_field: 'articles_id' }, schema: { on_delete: 'CASCADE' } },
]

// What the website's API account may do. No filters or field lists: those need a
// paid licence, so the website API does its own "published only" filtering.
export const websiteCanRead = ['articles', 'articles_related', 'authors', 'categories', 'series', 'pages', 'navigation', 'homepage', 'themes', 'site_settings', 'redirects', 'directus_files']
export const editorCanManage = ['articles', 'articles_related', 'authors', 'categories', 'series', 'pages', 'navigation', 'homepage', 'themes', 'site_settings', 'redirects', 'feedback', 'directus_files', 'directus_folders']
