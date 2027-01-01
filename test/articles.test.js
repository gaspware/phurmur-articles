import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { language, start, texts } from './helpers.js'

let f, bo
before(async () => {
  f = await start()
  await f.sql`INSERT INTO sections (name, slug) VALUES ('Blog', 'blog'), ('Guides', 'guides')`
  await f.forum.permissions.load(f.sql)
  const rows = await f.sql`SELECT id FROM sections WHERE slug IN ('blog', 'guides')`
  await f.admin.post('/admin/extensions/articles/settings', { title: 'Articles', ...Object.fromEntries(rows.map((s) => [`sections.${s.id}`, 'yes'])) })
  bo = await f.member('bo')
})
after(() => f.close())
const write = async (section, title, body) => (await bo.post(`/s/${section}/new`, { title, body })).location

test('an article has a table of contents and leads to others', async () => {
  const body = `Intro\n\n## One <b>\n\n${'word '.repeat(700)}\n\n## Two\n\ntext\n\n### Under two\n\n## Three`
  const article = await write('blog', 'Long read', body)
  const other = await write('blog', 'Another', 'Short')
  const page = (await f.visitor().get(article)).text
  assert.match(page, /3 minutes to read/)
  assert.match(page, /<nav class="articles-contents">[^]*href="#part-1">One &lt;b&gt;<\/a>[^]*articles-below[^]*Under two/)
  assert.match(page, /<h\d id="part-2">Two<\/h/)
  assert.match(page, new RegExp(`More to read[^]*href="${other}"`))
  await bo.post(`/t/${other.split('/')[2]}/reply`, { body: '## A\n\n## B\n\n## C' })
  assert.doesNotMatch((await bo.get(other)).text, /articles-contents/)
  assert.doesNotMatch((await bo.get(await write('general', 'Plain', body))).text, /articles-contents|minutes to read|More to read/)
  assert.deepEqual(f.errors, [])
})

test('the page with all articles', async () => {
  await write('guides', 'How to knot', 'Take a rope')
  const all = (await f.visitor().get('/x/articles/')).text
  for (const title of ['Long read', 'Another', 'How to knot', '1 comment<']) assert.ok(all.includes(title), title)
  assert.doesNotMatch(all, /Plain|Write an article/)
  const guides = (await bo.get('/x/articles/?section=guides')).text
  assert.match(guides, /How to knot[^]*Take a rope/)
  assert.match(guides, /href="\/s\/guides\/new">Write an article/)
  assert.doesNotMatch(guides, /Long read/)
  for (const query of ['?section=general', '?page=5']) assert.equal((await bo.get(`/x/articles/${query}`)).status, 404)
  assert.match((await bo.get('/s/blog')).text, /x\/articles\/\?section=blog/)

  const [{ id }] = await f.sql`SELECT id FROM sections WHERE slug = 'guides'`
  await f.sql`INSERT INTO permissions (group_id, section_id, permission, allowed) SELECT id, ${id}, 'section.view', false FROM groups WHERE system = 'guests'`
  await f.forum.permissions.load(f.sql)
  assert.doesNotMatch((await f.visitor().get('/x/articles/')).text, /How to knot|Guides/)
  assert.equal((await f.visitor().get('/x/articles/?section=guides')).status, 404)
  assert.deepEqual(f.errors, [])
})

test('every text is in Norwegian', () => {
  assert.deepEqual(texts().filter((text) => !(text in language('nb'))), [])
})
