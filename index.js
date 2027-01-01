const PAGE = 12

/** @param {import('../phurmur/src/extensions/api.ts').ExtensionApi} phurmur */
export default function (phurmur) {
  const { html, t, tn } = phurmur
  const chosen = new Set(phurmur.setting('sections'))
  const isArticle = (topic) => chosen.has(topic.sectionId)
  /** The name as the admin wrote it, or translated when it was left alone. */
  const pageTitle = () => t(phurmur.setting('title') || 'Articles')
  const visible = async (can) => (await phurmur.sections.list()).filter((s) => chosen.has(s.id) && can('section.view', s.id))

  const minutes = (text) => Math.max(1, Math.round(text.split(/\s+/).length / 220))
  const readingTime = (text) => tn('{n} minute to read', '{n} minutes to read', minutes(text))

  const cards = async (topics, { lead = false } = {}) => {
    const first = await phurmur.posts.first(topics.map((x) => x.id))
    return html`<ul class="articles-cards">${topics.filter((x) => first.has(x.id)).map((topic, i) => {
      const post = first.get(topic.id)
      const big = lead && i === 0
      const { text, image } = phurmur.summary(post.body, big ? 320 : 160)
      const href = phurmur.topics.url(topic)
      return html`<li class="panel${big ? ' articles-lead' : ''}">
        ${image && html`<a class="articles-picture" href="${href}" tabindex="-1" aria-hidden="true"><img src="${image}" alt="" loading="lazy"></a>`}
        <div>
          <h2><a href="${href}">${topic.title}</a></h2>
          <p>${text}</p>
          <p class="meta">${phurmur.person(post)} · ${phurmur.date(topic.createdAt)} · ${readingTime(post.body)}${topic.replyCount > 0 && html` · ${tn('{n} comment', '{n} comments', topic.replyCount)}`}</p>
        </div>
      </li>`
    })}</ul>`
  }

  // The article itself

  phurmur.postHtml(async (body, post) => {
    if (post.number !== 1) return body
    const topic = await phurmur.topics.get(post.topicId)
    if (!topic || !isArticle(topic)) return body
    const parts = []
    const withIds = body.replace(/<h([1-6])>([^]*?)<\/h\1>/g, (all, level, inside) => {
      // The text of a heading is escaped already, so only the tags around words go.
      const text = inside.replace(/<[^>]*>/g, '').trim()
      if (!text) return all
      parts.push({ level: Number(level), text })
      return `<h${level} id="part-${parts.length}">${inside}</h${level}>`
    })
    const top = Math.min(...parts.map((p) => p.level))
    const contents = parts.length < 3 ? '' : `<nav class="articles-contents"><p><b>${t('In this article')}</b></p><ol>${parts.map((p, i) => (p.level > top + 1 ? '' : `<li${p.level > top ? ' class="articles-below"' : ` value="${parts.slice(0, i + 1).filter((x) => x.level === top).length}"`}><a href="#part-${i + 1}">${p.text}</a></li>`)).join('')}</ol></nav>`
    return `<p class="meta">${readingTime(post.body)}</p>${contents}<div class="articles-text">${withIds}</div>`
  })

  phurmur.slot('post.footer', {
    prepare: async (posts, { topic }) => (isArticle(topic) && posts.some((p) => p.number === 1)
      ? (await phurmur.topics.newest({ sectionId: topic.sectionId, limit: 4 })).filter((x) => x.id !== topic.id).slice(0, 3) : []),
    render: (post, context, more) => post.number === 1 && more.length > 0 && html`<aside class="articles-more"><h2>${t('More to read')}</h2>
      <ul>${more.map((x) => html`<li><a href="${phurmur.topics.url(x)}">${x.title}</a> <span class="meta">${phurmur.date(x.createdAt)}</span></li>`)}</ul></aside>`,
  })

  phurmur.slot('section.header', {
    render: (section) => chosen.has(section.id) && html`<p><a class="button quiet" href="${phurmur.url('')}?section=${section.slug}">${t('Read as articles')}</a></p>`,
  })

  // All articles

  phurmur.route('GET', '', async ({ query, can }) => {
    const sections = await visible(can)
    const one = query.section && sections.find((s) => s.slug === query.section)
    if (!sections.length || (query.section && !one)) return null
    const page = /^[1-9]\d{0,4}$/.test(query.page ?? '') ? Number(query.page) : 1
    const topics = await phurmur.topics.newest({ sectionIds: one ? [one.id] : sections.map((s) => s.id), limit: PAGE + 1, offset: (page - 1) * PAGE })
    if (!topics.length && page > 1) return null
    const address = (change) => {
      const words = new URLSearchParams(Object.entries({ section: one?.slug, ...change }).filter(([, v]) => v)).toString()
      return phurmur.url('') + (words && `?${words}`)
    }
    const writeIn = (one ? [one] : sections).filter((s) => can('topic.create', s.id))
    return {
      title: one ? one.name : pageTitle(),
      body: html`
        ${sections.length > 1 && html`<nav class="tabs" aria-label="${t('Sections')}"><a href="${phurmur.url('')}"${!one && html` aria-current="page"`}>${t('All')}</a>${sections.map((s) => html`<a href="${phurmur.url('')}?section=${s.slug}"${s === one && html` aria-current="page"`}>${s.name}</a>`)}</nav>`}
        ${writeIn.length === 1 && html`<p><a class="button" href="/s/${writeIn[0].slug}/new">${t('Write an article')}</a></p>`}
        ${topics.length ? await cards(topics.slice(0, PAGE), { lead: page === 1 }) : html`<p>${t('There are no articles yet.')}</p>`}
        <p class="row">${page > 1 && html`<a href="${address({ page: page > 2 ? page - 1 : undefined })}">${t('Newer')}</a>`}${topics.length > PAGE && html`<a href="${address({ page: page + 1 })}">${t('Older')}</a>`}</p>`,
    }
  })

  phurmur.block({
    slug: 'latest',
    name: 'Latest articles',
    description: 'The newest articles as cards with pictures',
    schema: { fields: [
      { name: 'title', label: 'Title', type: 'text', default: 'Latest articles' },
      { name: 'limit', label: 'How many', type: 'number', default: 3, min: 1, max: 12 },
      { name: 'lead', label: 'Show the newest one larger', type: 'checkbox', default: false },
    ] },
    render: async ({ title, limit, lead }, { can }) => {
      const sectionIds = (await visible(can)).map((s) => s.id)
      const topics = sectionIds.length ? await phurmur.topics.newest({ sectionIds, limit }) : []
      return topics.length > 0 && html`<section>${title && html`<h2>${title}</h2>`}${await cards(topics, { lead })}<p><a href="${phurmur.url('')}">${t('All articles')}</a></p></section>`
    },
  })
}
