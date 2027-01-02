import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { language, start, texts } from './helpers.js'

let f, bo
before(async () => {
  f = await start()
  await f.sql`INSERT INTO sections (name, slug) VALUES ('Blog', 'blog'), ('Guides', 'guides')`
  await f.forum.permissions.load(f.sql)
  const rows = await f.sql`SELECT id FROM sections WHERE slug IN ('blog', 'guides')`
  await f.admin.post('/admin/extensions/articles/settings', { title: 'Articles', articlePage: 'yes', ...Object.fromEntries(rows.map((s) => [`sections.${s.id}`, 'yes'])) })
  bo = await f.member('bo')
})
after(() => f?.close())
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

test('an article is a page with comments', async () => {
  const article = await write('blog', 'With a picture', '![A knot](/uploads/0123456789abcdef0123456789abcdef.webp)\n\nThe text')
  await f.admin.post(`/t/${article.split('/')[2]}/reply`, { body: 'Well put' })
  const page = (await bo.get(article)).text
  assert.match(page, /<h1>With a picture<\/h1>[^]*1 minute to read[^]*articles-opening"><img[^]*articles-text">\s*<p>The text[^]*Comments<\/h2>[^]*Well put[^]*More to read<\/h2>[^]*articles-tiles/)
  assert.doesNotMatch(page, /articles-field/)
  assert.match(page, /articles-kicker"><a href="\/x\/articles\/\?section=blog">Blog</)
  assert.match((await bo.get(await write('blog', 'Only words', 'Short'))).text, /articles-heading articles-field/)
  assert.equal(page.match(/<img [^>]*0123456789abcdef/g).length, 1)
  const wide = (await bo.get(await write('blog', 'Wide', '::::wide\n![A knot](/uploads/0123456789abcdef0123456789abcdef.webp "On the quay")\n::::\n\n::::note Bring\nRope\n::::'))).text
  assert.match(wide, /articles-opening"><img[^>]*><figcaption>On the quay<\/figcaption><\/figure>[^]*articles-text">\s*<div class="md-note"/)
  assert.match((await bo.get('/s/blog/new')).text, /data-blocks="yes"[^]*Publish article/)
  assert.deepEqual(f.errors, [])
})

test('a featured image and a summary', async () => {
  const dot = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  const picture = /\/uploads\/([0-9a-f]{32}\.png)/.exec((await bo.upload('/uploads', dot, 'dot.png')).text)[1]
  const { location } = await bo.post('/s/blog/new', { title: 'Featured', body: '![Inside](/uploads/0123456789abcdef0123456789abcdef.webp)\n\nThe text', picture, caption: 'By <Bo>', summary: 'In a few words' })
  const page = (await bo.get(location)).text
  assert.match(page, new RegExp(`<h1>Featured</h1>\\s*<p class="articles-summary">In a few words</p>[^]*articles-opening"><img src="/uploads/${picture}" alt="By &lt;Bo&gt;"><figcaption>By &lt;Bo&gt;</figcaption></figure>[^]*articles-introduced[^]*<img[^>]*0123456789abcdef`))
  assert.match((await bo.get('/x/articles/')).text, new RegExp(`${picture}[^]*Featured[^]*In a few words`))
  // Two sections to choose from, and only those with articles.
  const choice = (await bo.get('/x/articles/write')).text
  assert.match(choice, /\/s\/blog\/new[^]*\/s\/guides\/new/)
  assert.doesNotMatch(choice, /href="\/s\/general\/new"/)
  assert.match((await bo.get('/')).text, /href="\/x\/articles\/write">Write an article/)
  assert.match((await f.visitor().get('/x/articles/write')).location, /^\/sign-in/)
  assert.doesNotMatch((await f.visitor().get('/')).text, /articles\/write/)
  assert.deepEqual(f.errors, [])
})

test('the page with all articles', async () => {
  await write('guides', 'How to knot', 'Take a rope')
  const all = (await f.visitor().get('/x/articles/')).text
  for (const title of ['Long read', 'Another', 'How to knot', '1 comment<']) assert.ok(all.includes(title), title)
  assert.doesNotMatch(all, /Plain|Write an article/)
  assert.match((await f.visitor().get('/x/articles/?utm=1&section=guides')).text, /rel="canonical" href="[^"]*\/x\/articles\/\?section=guides"/)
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

test('front pages', async () => {
  const choose = (id) => f.admin.post('/admin/front', { front: `articles:${id}` })
  const visitor = f.visitor()
  assert.match((await f.admin.get('/admin/front')).text, /Magazine[^]*Blog[^]*Cards/)
  for (const id of ['magazine', 'blog', 'cards']) {
    assert.equal((await choose(id)).status, 303)
    const page = (await visitor.get('/')).text
    assert.ok(page.includes('Long read') && page.includes('Another'), id)
    // Visitors can't see this section since the last test.
    assert.doesNotMatch(page, /How to knot|Guides/)
    if (id !== 'cards') assert.match(page, /New in the forum[^]*Plain/)
  }
  // The pinned one leads the magazine.
  await choose('magazine')
  const hero = async () => /articles-hero[^]*?<h2><a[^>]*>([^<]*)/.exec((await f.admin.get('/')).text)[1]
  assert.equal(await hero(), 'How to knot')
  await f.sql`UPDATE topics SET pinned = true WHERE title = 'Long read'`
  assert.equal(await hero(), 'Long read')
  assert.match((await f.admin.get('/')).text, /section=guides[^]*How to knot/)

  await choose('blog')
  const [{ id }] = await f.sql`SELECT id FROM sections WHERE slug = 'blog'`
  for (let i = 1; i <= 6; i++) {
    const [topic] = await f.sql`INSERT INTO topics (section_id, author_id, title) VALUES (${id}, ${bo.id}, ${`Entry ${i}`}) RETURNING id`
    await f.sql`INSERT INTO posts (topic_id, author_id, number, body) VALUES (${topic.id}, ${bo.id}, 1, 'Text')`
  }
  assert.match((await visitor.get('/')).text, /href="\?page=2"/)
  const second = (await visitor.get('/?page=2')).text
  assert.match(second, /Long read[^]*href="\?page=1">Newer/)
  assert.doesNotMatch(second, /Entry/)
  assert.equal((await visitor.get('/?page=20')).location, '/')
  // The admin arranges the page.
  const arrange = (layout) => f.admin.post('/admin/layout/articles:blog', { layout: JSON.stringify(layout) })
  assert.match((await f.admin.get('/admin/layout/articles:blog')).text, /Articles: Blog/)
  await arrange({ left: [{ type: 'articles-more', data: { title: 'Also' } }], main: [{ type: 'articles-blog', data: { limit: 2, length: 0 } }] })
  const arranged = (await visitor.get('/')).text
  assert.match(arranged, /Entry 6[^]*Entry 5[^]*at-left[^]*Also/)
  assert.doesNotMatch(arranged, /New in the forum/)
  await f.admin.post('/admin/layout/articles:blog/reset', {})
  assert.match((await visitor.get('/')).text, /New in the forum/)
  // Without articles to read, the forum shows.
  await f.admin.post('/admin/extensions/articles/settings', { title: 'Articles' })
  assert.match((await visitor.get('/')).text, /href="\/s\/general"/)
  assert.deepEqual(f.errors, [])
})

test('every text is in Norwegian', () => {
  assert.deepEqual(texts().filter((text) => !(text in language('nb'))), [])
})
