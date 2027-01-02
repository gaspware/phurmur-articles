# Articles for Phurmur

Sections for articles, with pictures, a table of contents and a page of their own. An official extension for [Phurmur](https://github.com/gaspware/phurmur) 0.15 or newer, in English and Norwegian.

- A topic in the sections you choose is an article: a page with the title and picture in large above one column of text, how long it takes to read, and a table of contents from three headings. Without a picture the title stands on a field in the colours of the theme. The first paragraph is set larger as an introduction, and the text in a serif typeface unless you turn that off. The replies are the comments below, and other articles come last. Turn that off in the settings to keep the usual thread.
- **Write an article** is in the menu under your picture, and on the page with all articles, for those who may. An article can have a featured image with a text below it, and a summary. They are shown at the top, on the front pages and lists, and when someone shares the link. Without them, the first picture and the start of the text are used.
- Articles are written with blocks: notes, columns, wide images, images side by side, tables and more. Add one with **Add block** or `/`, and move it with the arrows or by dragging.
- All articles are at `/x/articles/`, with the first picture of each. Add that address to the menu of your forum.
- **Three front pages** to choose from under **Admin → Front page**. The forum itself moves to `/forum` and gets a link at the top.
  - *Magazine*: one big article, others beside it, and a row for each section. Pin an article in its section to keep it on top.
  - *Blog*: one article below the other, with a large picture and the first lines of each.
  - *Cards*: a grid with the newest one larger.
- **Arrange them yourself** under **Admin → Layout**: the front pages, the page of an article and the page with all articles are made of blocks that you can move, change, add and remove, with room for some on the left and the right. The blocks are *Big article*, *Row of articles*, *Articles below each other*, *Latest articles*, *Sections with articles*, *More to read*, *New in the forum* and *Button to write an article*, and they can go on any other page too.

The front pages, layouts and article pages need Phurmur 0.20, writing with blocks needs 0.21, and featured images and summaries need 0.22. With an older one the rest still works.

Choose the sections on the page of the extension under **Admin → Extensions**. To decide who writes articles, set who may start topics in those sections under **Admin → Groups**. Nothing is stored apart from the topics, so turning it off loses nothing.

## Installing

Install the zip from a release under **Admin → Extensions**, and turn it on. To make the zip yourself, run `npm run pack`.

## Working on it

There is nothing to build and there are no packages to install. The tests run in a real Phurmur, so put a copy of its repository beside this one, run `npm ci` there, and start PostgreSQL as its README says. Then run `npm test` here. `PHURMUR_DIR` is for a copy somewhere else.

To release a new version, change the number in `phurmur.json` on `main`. GitHub makes the release. Never change a file in `migrations/` that has been released.

Licence: [MPL 2.0](LICENSE).
