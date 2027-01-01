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

  // The front pages an admin can choose

  const front = async ({ can, query }, render, { many, paged = false }) => {
    const sections = await visible(can)
    if (!sections.length) return null
    const sectionIds = sections.map((s) => s.id)
    const page = paged && /^[1-9]\d{0,4}$/.test(query.page ?? '') ? Number(query.page) : 1
    const topics = await phurmur.topics.newest({ sectionIds, limit: many + 1, offset: (page - 1) * many })
    if (!topics.length) return page > 1 ? { redirect: '/' } : null
    return { body: await render({ sections, sectionIds, topics: topics.slice(0, many), page, more: topics.length > many, can }) }
  }
  /** The newest topics that aren't articles. */
  const forumTopics = async (can, limit) => {
    if (!phurmur.setting('forumTopics')) return null
    const sectionIds = (await phurmur.sections.list()).filter((s) => !s.extension && !chosen.has(s.id) && can('section.view', s.id)).map((s) => s.id)
    const topics = sectionIds.length ? await phurmur.topics.newest({ sectionIds, limit }) : []
    return topics.length > 0 && html`<section><h2 class="articles-label">${t('New in the forum')}</h2>
      <ul class="articles-lines">${topics.map((x) => html`<li><a href="${phurmur.topics.url(x)}">${x.title}</a> <span class="meta">${x.author && html`${x.author} · `}${phurmur.date(x.createdAt)}</span></li>`)}</ul>
      <p><a href="/forum">${t('Go to the forum')}</a></p></section>`
  }
  const sectionList = (sections) => sections.length > 1 && html`<nav aria-label="${t('Sections')}"><h2 class="articles-label">${t('Sections')}</h2>
    <ul class="articles-lines">${sections.map((s) => html`<li><a href="${phurmur.url('')}?section=${s.slug}">${s.icon && `${s.icon} `}${s.name}</a></li>`)}</ul></nav>`
  const Write = (sections, can) => {
    const open = sections.filter((s) => can('topic.create', s.id))
    return open.length > 0 && html`<p class="row">${open.length === 1 ? html`<a class="button quiet" href="/s/${open[0].slug}/new">${t('Write an article')}</a>` : html`<a class="button quiet" href="/new">${t('Write an article')}</a>`}</p>`
  }
  const Pages = (page, more) => (page > 1 || more) && html`<nav class="row articles-pages" aria-label="${t('Pages')}">${page > 1 && html`<a class="button quiet" href="/${page > 2 && html`?page=${page - 1}`}">${t('Newer')}</a>`}${more && html`<a class="button quiet" href="/?page=${page + 1}">${t('Older')}</a>`}</nav>`
  /** Everything about an article that the designs put together in their own way. */
  const details = async (topics, sections, length) => {
    const first = await phurmur.posts.first(topics.map((x) => x.id))
    const names = new Map(sections.map((s) => [s.id, s]))
    return topics.filter((x) => first.has(x.id)).map((topic) => {
      const post = first.get(topic.id)
      const { text, image } = phurmur.summary(post.body, length)
      const href = phurmur.topics.url(topic)
      const section = names.get(topic.sectionId)
      return {
        topic, text, post, href,
        picture: (eager) => image && html`<a class="articles-picture" href="${href}" tabindex="-1" aria-hidden="true"><img src="${image}" alt="" loading="${eager ? 'eager' : 'lazy'}"></a>`,
        kicker: section && sections.length > 1 && html`<p class="articles-kicker"><a href="${phurmur.url('')}?section=${section.slug}">${section.name}</a></p>`,
        title: html`<a href="${href}">${topic.title}</a>`,
        about: html`<p class="meta">${phurmur.person(post)} · ${phurmur.date(topic.createdAt)} · ${readingTime(post.body)}${topic.replyCount > 0 && html` · ${tn('{n} comment', '{n} comments', topic.replyCount)}`}</p>`,
        short: html`<p class="meta">${phurmur.date(topic.createdAt)} · ${readingTime(post.body)}</p>`,
      }
    })
  }

  const magazine = async ({ sections, sectionIds, topics, can }) => {
    // What a moderator pins in its section is the big one.
    const [pinned] = await phurmur.topics.newest({ sectionIds, pinned: true, limit: 1 })
    const order = pinned ? [pinned, ...topics.filter((x) => x.id !== pinned.id)] : topics
    const [lead, ...others] = await details(order, sections, 280)
    if (!lead) return null
    const beside = others.slice(0, 4)
    const used = new Set([lead, ...beside].map((x) => x.topic.id))
    const Tile = (x, kicker) => html`<li>${x.picture()}<div>${kicker && x.kicker}<h3>${x.title}</h3>${x.short}</div></li>`
    // With several sections each has a row of its own, and with one the rest just follow.
    const rows = sections.length > 1
      ? await Promise.all(sections.map(async (s) => ({ section: s, list: await details((await phurmur.topics.newest({ sectionIds: [s.id], limit: 9 })).filter((x) => !used.has(x.id)).slice(0, 4), sections, 120) })))
      : [{ list: others.slice(4, 12) }]
    const talk = await forumTopics(can, 6)
    return html`<div class="articles-magazine">
      <div class="articles-top${beside.length ? '' : ' articles-alone'}">
        <article class="articles-hero">${lead.picture(true)}<div>${lead.kicker}<h2>${lead.title}</h2><p class="articles-intro">${lead.text}</p>${lead.about}</div></article>
        ${beside.length > 0 && html`<ul class="articles-beside">${beside.map((x) => Tile(x, true))}</ul>`}
      </div>
      <div class="articles-columns${talk ? '' : ' articles-alone'}">
        <div>
          ${rows.filter((r) => r.list.length).map((r) => html`<section>
            <div class="articles-head"><h2 class="articles-label">${r.section ? r.section.name : t('More articles')}</h2>${r.section && html`<a href="${phurmur.url('')}?section=${r.section.slug}">${t('See all')}</a>`}</div>
            <ul class="articles-tiles">${r.list.map((x) => Tile(x))}</ul></section>`)}
          <div class="row"><a class="button" href="${phurmur.url('')}">${t('All articles')}</a>${Write(sections, can)}</div>
        </div>
        ${talk && html`<aside>${talk}</aside>`}
      </div>
    </div>`
  }

  const blog = async ({ sections, topics, page, more, can }) => {
    const list = await details(topics, sections, 600)
    const side = [Write(sections, can), sectionList(sections), await forumTopics(can, 6)].filter(Boolean)
    return html`<div class="articles-blog articles-columns${side.length ? '' : ' articles-alone'}">
      <div>${list.map((x, i) => html`<article>${x.kicker}<h2>${x.title}</h2>${x.about}${x.picture(i === 0)}<p class="articles-intro">${x.text}</p><p><a class="button quiet" href="${x.href}" aria-label="${t('Read “{title}”', { title: x.topic.title })}">${t('Read on')}</a></p></article>`)}
        ${Pages(page, more)}</div>
      ${side.length > 0 && html`<aside>${side}</aside>`}
    </div>`
  }

  // Older versions of Phurmur have only the block below.
  phurmur.frontPage?.({
    id: 'magazine', name: 'Magazine', description: 'One big article with others beside it, and a row for each section. Pin an article to keep it on top.',
    render: (request) => front(request, magazine, { many: 13 }),
  })
  phurmur.frontPage?.({
    id: 'blog', name: 'Blog', description: 'One article below the other, each with a large picture and its first lines.',
    render: (request) => front(request, blog, { many: 6, paged: true }),
  })
  phurmur.frontPage?.({
    id: 'cards', name: 'Cards', description: 'Articles as cards of the same size, with the newest one larger.',
    render: (request) => front(request, async ({ topics, page, more, sections, can }) => html`${await cards(topics, { lead: page === 1 })}<div class="row">${Pages(page, more)}${Write(sections, can)}</div>`, { many: PAGE + 1, paged: true }),
  })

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
