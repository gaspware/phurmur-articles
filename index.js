const PAGE = 12

/** @param {import('../phurmur/src/extensions/api.ts').ExtensionApi} phurmur */
export default function (phurmur) {
  const { html, t, tn } = phurmur
  const chosen = new Set(phurmur.setting('sections'))
  const isArticle = (topic) => chosen.has(topic.sectionId)
  /** The name as the admin wrote it, or translated when it was left alone. */
  const pageTitle = () => t(phurmur.setting('title') || 'Articles')
  const visible = async (can) => (await phurmur.sections.list()).filter((s) => chosen.has(s.id) && can('section.view', s.id))

  /** The sections where someone may write articles, and where the button for it leads. */
  const writable = async (can) => (await visible(can)).filter((s) => can('topic.create', s.id))
  const writeAt = (open) => (open.length === 1 ? `/s/${open[0].slug}/new` : phurmur.url('write'))

  const minutes = (text) => Math.max(1, Math.round(text.split(/\s+/).length / 220))
  const readingTime = (text) => tn('{n} minute to read', '{n} minutes to read', minutes(text))

  /** The picture and the words in lists: what the author chose, or else the start of the text. */
  const short = (topic, post, length) => {
    const { text, image } = phurmur.summary(post.body, length)
    return { text: topic.summary || text, image: topic.picture ?? image }
  }

  const cards = async (topics, { lead = false } = {}) => {
    const first = await phurmur.posts.first(topics.map((x) => x.id))
    return html`<ul class="articles-cards">${topics.filter((x) => first.has(x.id)).map((topic, i) => {
      const post = first.get(topic.id)
      const big = lead && i === 0
      const { text, image } = short(topic, post, big ? 320 : 160)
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

  // What the front pages are made of. The admin arranges these blocks under Layout.

  const pageOf = (query) => (/^[1-9]\d{0,4}$/.test(query.page ?? '') ? Number(query.page) : 1)
  /** The sections a block shows: the one that was chosen for it, or all of them. */
  const among = async (can, section) => (await visible(can)).filter((s) => !section || s.id === section)
  const Pages = (page, more) => (page > 1 || more) && html`<nav class="row articles-pages" aria-label="${t('Pages')}">${page > 1 && html`<a class="button quiet" href="?page=${page - 1}">${t('Newer')}</a>`}${more && html`<a class="button quiet" href="?page=${page + 1}">${t('Older')}</a>`}</nav>`
  const Lines = (topics, author) => html`<ul class="articles-lines">${topics.map((x) => html`<li><a href="${phurmur.topics.url(x)}">${x.title}</a> <span class="meta">${author && x.author && html`${x.author} · `}${phurmur.date(x.createdAt)}</span></li>`)}</ul>`
  const Tile = (x, kicker) => html`<li>${x.picture()}<div>${kicker && x.kicker}<h3>${x.title}</h3>${x.short}</div></li>`
  /** Everything about an article that the designs put together in their own way. */
  const details = async (topics, sections, length) => {
    const first = await phurmur.posts.first(topics.map((x) => x.id))
    const names = new Map(sections.map((s) => [s.id, s]))
    return topics.filter((x) => first.has(x.id)).map((topic) => {
      const post = first.get(topic.id)
      const { text, image } = short(topic, post, length)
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
  /** The big article and those beside it. What a moderator pins in its section comes first. */
  const leading = async ({ section, beside, pinned }, can) => {
    const sectionIds = (await among(can, section)).map((s) => s.id)
    if (!sectionIds.length) return []
    const [[top], topics] = await Promise.all([
      pinned ? phurmur.topics.newest({ sectionIds, pinned: true, limit: 1 }) : [], phurmur.topics.newest({ sectionIds, limit: beside + 1 }),
    ])
    return (top ? [top, ...topics.filter((x) => x.id !== top.id)] : topics).slice(0, beside + 1)
  }
  const sectionField = { name: 'section', label: 'Section', type: 'section', help: 'One of the sections with articles. Leave it at all sections to show every article.' }

  phurmur.block({
    slug: 'lead', name: 'Big article', description: 'One article in large, with others beside it',
    schema: { fields: [
      sectionField,
      { name: 'beside', label: 'How many beside it', type: 'number', default: 4, min: 0, max: 8 },
      { name: 'pinned', label: 'Show a pinned article first', type: 'checkbox', default: true },
      { name: 'words', label: 'Show the first lines', type: 'checkbox', default: true },
    ] },
    render: async (data, { can }) => {
      const [lead, ...beside] = await details(await leading(data, can), await visible(can), 280)
      return lead && html`<div class="articles-magazine articles-top${beside.length ? '' : ' articles-alone'}">
        <article class="articles-hero">${lead.picture(true)}<div>${lead.kicker}<h2>${lead.title}</h2>${data.words && html`<p class="articles-intro">${lead.text}</p>`}${lead.about}</div></article>
        ${beside.length > 0 && html`<ul class="articles-beside">${beside.map((x) => Tile(x, true))}</ul>`}
      </div>`
    },
  })

  phurmur.block({
    slug: 'row', name: 'Row of articles', description: 'Small pictures with titles. Leaves out what the big article on the same page shows.',
    schema: { fields: [
      { name: 'title', label: 'Title', type: 'text', help: 'Empty gives the name of the section.' },
      sectionField,
      { name: 'each', label: 'A row for each section', type: 'checkbox', default: false },
      { name: 'limit', label: 'How many', type: 'number', default: 4, min: 1, max: 24 },
    ] },
    render: async ({ title, section, each, limit }, { can, blocks = [] }) => {
      const [sections, all] = await Promise.all([among(can, section), visible(can)])
      if (!sections.length) return null
      const big = (await Promise.all(blocks.filter((b) => b.slug === 'lead').map((b) => leading(b.data, can)))).flat()
      const used = new Set(big.map((x) => x.id))
      // With only one section, a row for each is just a row.
      const rows = each && sections.length > 1 ? sections.map((s) => [s]) : [sections]
      const lists = await Promise.all(rows.map(async (row) => {
        const topics = await phurmur.topics.newest({ sectionIds: row.map((s) => s.id), limit: Math.min(100, limit + used.size) })
        return { section: row.length === 1 && all.length > 1 ? row[0] : null, list: await details(topics.filter((x) => !used.has(x.id)).slice(0, limit), all, 120) }
      }))
      return lists.some((x) => x.list.length) && html`<div class="articles-magazine">${lists.filter((x) => x.list.length).map((x) => html`<section>
        <div class="articles-head"><h2 class="articles-label">${(!(each && x.section) && title) || (x.section ? x.section.name : t('More articles'))}</h2><a href="${phurmur.url('')}${x.section && `?section=${x.section.slug}`}">${t('See all')}</a></div>
        <ul class="articles-tiles">${x.list.map((a) => Tile(a, !x.section))}</ul></section>`)}</div>`
    },
  })

  phurmur.block({
    slug: 'blog', name: 'Articles below each other', description: 'Each with a large picture and its first lines, and older ones on the next pages',
    schema: { fields: [
      sectionField,
      { name: 'limit', label: 'How many on a page', type: 'number', default: 6, min: 1, max: 24 },
      { name: 'length', label: 'How many letters of the text', type: 'number', default: 600, min: 0, max: 3000 },
      { name: 'picture', label: 'Show the picture', type: 'checkbox', default: true },
      { name: 'paged', label: 'Link to older articles', type: 'checkbox', default: true },
    ] },
    render: async ({ section, limit, length, picture, paged }, { can, query = {} }) => {
      const sections = await among(can, section)
      if (!sections.length) return null
      const page = paged ? pageOf(query) : 1
      const topics = await phurmur.topics.newest({ sectionIds: sections.map((s) => s.id), limit: limit + 1, offset: (page - 1) * limit })
      const list = await details(topics.slice(0, limit), await visible(can), length || 1)
      return html`<div class="articles-blog">${list.map((x, i) => html`<article>${x.kicker}<h2>${x.title}</h2>${x.about}${picture && x.picture(i === 0)}${length > 0 && html`<p class="articles-intro">${x.text}</p>`}<p><a class="button quiet" href="${x.href}" aria-label="${t('Read “{title}”', { title: x.topic.title })}">${t('Read on')}</a></p></article>`)}
        ${paged && Pages(page, topics.length > limit)}</div>`
    },
  })

  phurmur.block({
    slug: 'sections', name: 'Sections with articles', description: 'A list of links to them, when there is more than one',
    schema: { fields: [{ name: 'title', label: 'Title', type: 'text', default: 'Sections' }] },
    render: async ({ title }, { can }) => {
      const sections = await visible(can)
      return sections.length > 1 && html`<nav aria-label="${title ? t(title) : t('Sections')}">${title && html`<h2 class="articles-label">${t(title)}</h2>`}
        <ul class="articles-lines">${sections.map((s) => html`<li><a href="${phurmur.url('')}?section=${s.slug}">${s.icon && `${s.icon} `}${s.name}</a></li>`)}</ul></nav>`
    },
  })

  phurmur.block({
    slug: 'talk', name: 'New in the forum', description: 'The newest topics that aren’t articles, with a link to the forum',
    schema: { fields: [
      { name: 'title', label: 'Title', type: 'text', default: 'New in the forum' },
      { name: 'limit', label: 'How many', type: 'number', default: 6, min: 1, max: 20 },
    ] },
    render: async ({ title, limit }, { can }) => {
      const sectionIds = (await phurmur.sections.list()).filter((s) => !s.extension && !chosen.has(s.id) && can('section.view', s.id)).map((s) => s.id)
      const topics = sectionIds.length ? await phurmur.topics.newest({ sectionIds, limit }) : []
      return topics.length > 0 && html`<section>${title && html`<h2 class="articles-label">${t(title)}</h2>`}${Lines(topics, true)}<p><a href="/forum">${t('Go to the forum')}</a></p></section>`
    },
  })

  phurmur.block({
    slug: 'more', name: 'More to read', description: 'Other articles. Beside an article they come from the same section.',
    schema: { fields: [
      { name: 'title', label: 'Title', type: 'text', default: 'More to read' },
      { name: 'limit', label: 'How many', type: 'number', default: 4, min: 1, max: 20 },
      { name: 'pictures', label: 'Show pictures', type: 'checkbox', default: false },
    ] },
    render: async ({ title, limit, pictures }, { can, topic }) => {
      const sections = (await visible(can)).filter((s) => !topic || !isArticle(topic) || s.id === topic.sectionId)
      const topics = sections.length ? (await phurmur.topics.newest({ sectionIds: sections.map((s) => s.id), limit: limit + 1 })).filter((x) => x.id !== topic?.id).slice(0, limit) : []
      if (pictures && topics.length) {
        return html`<section class="articles-magazine">${title && html`<div class="articles-head"><h2 class="articles-label">${t(title)}</h2></div>`}
          <ul class="articles-tiles">${(await details(topics, sections, 120)).map((x) => Tile(x))}</ul></section>`
      }
      return topics.length > 0 && html`<section>${title && html`<h2 class="articles-label">${t(title)}</h2>`}${Lines(topics)}</section>`
    },
  })

  phurmur.block({
    slug: 'write', name: 'Button to write an article', description: 'Only shown to those who may write one',
    render: async (data, { can }) => {
      const open = await writable(can)
      return open.length > 0 && html`<p class="row articles-write"><a class="button quiet" href="${writeAt(open)}">${t('Write an article')}</a></p>`
    },
  })

  // The front pages an admin can choose. They need Phurmur 0.20, where their blocks can be arranged.

  const beside = [{ type: 'write' }, { type: 'sections' }, { type: 'talk' }]
  const frontPage = (id, name, description, blocks) => {
    if (!phurmur.layout) return
    phurmur.layout({ id, name, blocks })
    phurmur.frontPage({
      id, name, description, layout: id,
      // Without articles to read, people see the forum instead.
      render: async ({ can, query }) => {
        const sectionIds = (await visible(can)).map((s) => s.id)
        if (!sectionIds.length || !(await phurmur.topics.newest({ sectionIds, limit: 1 })).length) return null
        // No page shows fewer than one article at a time.
        const page = pageOf(query)
        if (page > 1 && !(await phurmur.topics.newest({ sectionIds, limit: 1, offset: page - 1 })).length) return { redirect: '/' }
        return { body: '' }
      },
    })
  }
  frontPage('magazine', 'Magazine', 'One big article with others beside it, and a row for each section. Pin an article to keep it on top.',
    { above: [{ type: 'lead' }], main: [{ type: 'row', data: { each: true } }], side: beside })
  frontPage('blog', 'Blog', 'One article below the other, each with a large picture and its first lines.',
    { main: [{ type: 'blog' }], side: beside })
  frontPage('cards', 'Cards', 'Articles as cards of the same size, with the newest one larger.',
    { main: [{ type: 'latest', data: { title: '', limit: 13, lead: true, paged: true } }, { type: 'write' }] })

  // The article itself

  const image = String.raw`(<img [^>]*>(?:<figcaption>[^<]*</figcaption>)?)`
  const opening = new RegExp(String.raw`^((?:<nav class="articles-contents">[^]*?</nav>)?<div class="articles-text">)\s*(?:<div class="md-wide">\s*<(p|figure)>${image}</\2>\s*</div>|<(p|figure)>${image}</\4>)`)
  const ownPage = !!phurmur.topicPage && phurmur.setting('articlePage')
  if (ownPage) {
    phurmur.layout({
      id: 'article', name: 'An article', blocks: { below: [{ type: 'more', data: { limit: 3, pictures: true } }] },
      example: async () => {
        const [topic] = chosen.size ? await phurmur.topics.newest({ sectionIds: [...chosen], limit: 1 }) : []
        return topic ? phurmur.topics.url(topic) : null
      },
    })
    phurmur.topicPage({
      section: (id) => chosen.has(id), layout: 'article', blocks: true, lead: true, words: { write: 'Write an article', publish: 'Publish article' },
      render: ({ topic, section, post, body, tags, tools }) => {
        // Without a featured image, a picture at the very start goes above the text, as wide as the page.
        const [all, before, , wide, , plain] = (!topic.picture && opening.exec(String(body))) || ['', '']
        const picture = topic.picture
          ? html`<img src="${topic.picture}" alt="${topic.caption}">${topic.caption && html`<figcaption>${topic.caption}</figcaption>`}`
          : (wide ?? plain) && phurmur.raw(wide ?? plain)
        // Without a picture the title stands on a field of colour, so that a short article looks like one too.
        return html`<header class="articles-heading${!picture && ' articles-field'}">
            <p class="articles-kicker"><a href="${phurmur.url('')}?section=${section.slug}">${section.name}</a></p>
            <h1>${topic.title}</h1>
            ${topic.summary && html`<p class="articles-summary">${topic.summary}</p>`}
            <p class="meta">${phurmur.person(post)} · ${phurmur.date(topic.createdAt)} · ${readingTime(post.body)}${post.editedAt && html` · ${t('Changed')} ${phurmur.date(post.editedAt)}`}</p>
          </header>
          ${picture && html`<figure class="articles-opening">${picture}</figure>`}
          <div class="body${phurmur.setting('serif') && ' articles-serif'}${topic.summary && ' articles-introduced'}">${phurmur.raw(before + String(body).slice(all.length))}</div>
          ${tags}${tools}`
      },
    })
  }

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
    return `${ownPage ? '' : `<p class="meta">${readingTime(post.body)}</p>`}${contents}<div class="articles-text">${withIds}</div>`
  })

  phurmur.slot('post.footer', {
    // The page of an article has a block for this.
    prepare: async (posts, { topic }) => (!ownPage && isArticle(topic) && posts.some((p) => p.number === 1)
      ? (await phurmur.topics.newest({ sectionId: topic.sectionId, limit: 4 })).filter((x) => x.id !== topic.id).slice(0, 3) : []),
    render: (post, context, more) => post.number === 1 && more.length > 0 && html`<aside class="articles-more"><h2>${t('More to read')}</h2>
      <ul>${more.map((x) => html`<li><a href="${phurmur.topics.url(x)}">${x.title}</a> <span class="meta">${phurmur.date(x.createdAt)}</span></li>`)}</ul></aside>`,
  })

  phurmur.slot('section.header', {
    render: (section) => chosen.has(section.id) && html`<p><a class="button quiet" href="${phurmur.url('')}?section=${section.slug}">${t('Read as articles')}</a></p>`,
  })

  // Writing one

  if (chosen.size) phurmur.link({ place: 'menu', label: 'Write an article', path: 'write', permission: 'topic.create', sections: () => [...chosen] })
  phurmur.route('GET', 'write', async ({ member, can }) => {
    if (!member) return { redirect: `/sign-in?next=${encodeURIComponent(phurmur.url('write'))}` }
    const open = await writable(can)
    if (open.length === 1) return { redirect: writeAt(open) }
    return {
      title: t('Write an article'),
      body: open.length ? html`<p class="lead">${t('Choose where it belongs.')}</p>
        <ul class="articles-cards">${open.map((s) => html`<li class="panel"><div><h2><a href="/s/${s.slug}/new">${s.icon && `${s.icon} `}${s.name}</a></h2>${s.description && html`<p>${s.description}</p>`}</div></li>`)}</ul>`
        : html`<p>${t('You can’t write articles here.')}</p>`,
    }
  })

  // All articles

  phurmur.layout?.({ id: 'all', name: 'All articles', blocks: {}, example: () => phurmur.url('') })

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
    const open = (await writable(can)).filter((s) => !one || s.id === one.id)
    return {
      title: one ? one.name : pageTitle(), layout: 'all',
      // For search engines and shared links. Phurmur before 0.21.1 leaves it out.
      meta: { description: one?.description || undefined, path: address({ page: page > 1 ? page : undefined }) },
      body: html`
        ${sections.length > 1 && html`<nav class="tabs" aria-label="${t('Sections')}"><a href="${phurmur.url('')}"${!one && html` aria-current="page"`}>${t('All')}</a>${sections.map((s) => html`<a href="${phurmur.url('')}?section=${s.slug}"${s === one && html` aria-current="page"`}>${s.name}</a>`)}</nav>`}
        ${open.length > 0 && html`<p><a class="button" href="${writeAt(open)}">${t('Write an article')}</a></p>`}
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
      { name: 'limit', label: 'How many', type: 'number', default: 3, min: 1, max: 24 },
      { name: 'lead', label: 'Show the newest one larger', type: 'checkbox', default: false },
      sectionField,
      { name: 'paged', label: 'Link to older articles', type: 'checkbox', default: false },
    ] },
    render: async ({ title, limit, lead, section, paged }, { can, query = {} }) => {
      const sectionIds = (await among(can, section)).map((s) => s.id)
      const page = paged ? pageOf(query) : 1
      const topics = sectionIds.length ? await phurmur.topics.newest({ sectionIds, limit: limit + 1, offset: (page - 1) * limit }) : []
      return topics.length > 0 && html`<section>${title && html`<h2>${t(title)}</h2>`}${await cards(topics.slice(0, limit), { lead: lead && page === 1 })}${paged ? Pages(page, topics.length > limit) : html`<p><a href="${phurmur.url('')}">${t('All articles')}</a></p>`}</section>`
    },
  })
}
