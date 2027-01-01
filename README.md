# Articles for Phurmur

Sections for articles, with pictures, a table of contents and a page of their own. An official extension for [Phurmur](https://github.com/gaspware/phurmur) 0.15 or newer, in English and Norwegian.

- A topic in the sections you choose is an article: it shows how long it takes to read, and from three headings it gets a table of contents. Replies are the comments.
- All articles are at `/x/articles/`, with the first picture of each. Add that address to the menu of your forum.
- The block **Latest articles** puts them on the front page.

Choose the sections on the page of the extension under **Admin → Extensions**. To decide who writes articles, set who may start topics in those sections under **Admin → Groups**. Nothing is stored apart from the topics, so turning it off loses nothing.

## Installing

Install the zip from a release under **Admin → Extensions**, and turn it on. To make the zip yourself, run `npm run pack`.

## Working on it

There is nothing to build and there are no packages to install. The tests run in a real Phurmur, so put a copy of its repository beside this one, run `npm ci` there, and start PostgreSQL as its README says. Then run `npm test` here. `PHURMUR_DIR` is for a copy somewhere else.

A new version needs its number in `phurmur.json` and a tag such as `v1.0.1`, which makes the release. Never change a file in `migrations/` that has been released.

Licence: [MPL 2.0](LICENSE).
