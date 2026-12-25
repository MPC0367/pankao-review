# The website's texts in SPINE

SPINE (O2's back office) has a **Website** page where the English and Thai texts of this website are changed. Nobody edits
code for that. This folder is the website's side of it.

## What happens when somebody presses Publish

1. SPINE puts the changes on the `cms-inbox` branch of this repository.
2. The workflow there runs `cms/build.mjs` on `gh-pages`, the branch GitHub Pages serves. It refuses a change if the words on
   the website moved since it was typed, if a language is missing, or if it has a figure or a word this website never uses
   (`never.mjs`).
3. The new words are put into the pages, in every place where the text stands. The pages are then read again and compared:
   every asked text reads as sent and nothing else moved, or everything goes back and SPINE is told.
4. The new revision is committed to `gh-pages`. That starts GitHub Pages; the workflow asks for the build as well, to be safe.
   If the build fails, the website stays as it was, and it is asked for once more.
5. SPINE is answered last, when the website itself shows the words: usually after a minute or two. If GitHub fails, the build
   fails or a run is stopped, the run is red, nothing is answered and the publication stays in the queue. When the cause is
   gone, press Re-run on "Publish texts from SPINE" and it carries on from there; so does the next publication. A publication
   that already arrived is not made twice.

Every revision is kept in `content/r<N>.json`.

## For whoever edits this website by hand

**The pages on `gh-pages` are the master copy.** Pull before you edit: SPINE may have published since. Never publish a whole
folder over this branch from an older copy: that takes away the texts written in SPINE, and this editor with them. Work in a
clone of this branch, and publish from there.

- A text carries its key on the page: `data-cms="home.005"`; `data-cms-alt` for the description of a photograph,
  `data-cms-label` for a label only screen readers say, `data-cms-says` for a label put together from other texts. Keep them
  when you change a page. The same key in several places is one text: change it in all of them.
- The "Website texts" workflow reads the pages again after a push, so SPINE never shows old words. To do it yourself:
  `node cms/extract.mjs --write`, then `node cms/test.mjs`.
- A new text gets a key on the page (en, th and zh) and a line in `texts.mjs`: its place in SPINE, a name, and either the
  greatest length or the reason it is locked.
- **A text with a link or italics inside** is locked by itself, and the others go on. Take the markup out, and it opens again.
- **A new page** goes into `PAGES` in `site.mjs`, in all three languages, before it is pushed. A page that is taken away goes out of
  it, and its texts out of `texts.mjs`. The test says so when one is forgotten.
- `index.html` (the front page that chooses a language) and `404.html` are not in SPINE: change them here.
- One label stands only in `site.js`, in three languages (“View the noodle”, beside the pointer). It is not in SPINE either.
- **Chinese is not in SPINE.** A sentence changed there keeps its old Chinese until O2 changes it: look for the same key in
  `zh/`. The script that made the Chinese pages by looking for the English sentences is not used any more: those sentences
  change now. Whoever needs one again finds a text by its key.
- Thai words that stay on one line are wrapped (`<span class="ph">`). `written.json` keeps how they were written, so an old
  sentence comes back exactly; a new one is wrapped by itself.
- The workflow writes the list first and judges it after. If its last step, "Check", is red, SPINE already has your words, but
  something needs a look (a text without a key, a page nobody listed, or a figure in a text that can be changed in SPINE). Put it right by hand.
- The one script written into each page is allowed by its fingerprint, in the same page. Neither is touched from here.
- Nobody's name goes into this repository with a publication. Who pressed Publish is kept in SPINE.

## The way back

First look in `inbox/queue` on the `cms-inbox` branch and remove what waits there: it would come back with the next publication.

**To the day before.** Before SPINE has published anything: revert the commit that brought the editor in, and push. After it has published, revert
SPINE's own commits too ("Website texts: ..."), newest first, together with the editor's, in one go:

    git log --oneline --grep='^Website texts: '

Words typed in SPINE go with them.

**Without losing a word.** This keeps what is on the pages now, also what was changed by hand since:

    node cms/remove.mjs --write

It takes the keys off the pages, the preview's lines out of `site.js`, and this folder, `content/` and the workflow away. Look at
the difference, commit and push.

Either way, tell whoever looks after SPINE, so that the website is disconnected there; then the `cms-inbox` branch can go.

## The files

| | |
|---|---|
| `kit/` | Reading the pages, checking words, publishing, proving. The same for O2's websites, but for `marks.mjs` and `render.mjs`, which read and write a text by its key. |
| `texts.mjs` | Which texts are listed, their names, and what is locked and why. |
| `site.mjs`, `never.mjs` | This website's pages; the words and figures a changed text may not have. |
| `extract.mjs`, `build.mjs`, `test.mjs`, `remove.mjs` | The four commands. They need Node 24 and nothing installed. |
| `cms-inbox/` | What the `cms-inbox` branch holds. Copy it there once. |
| `registry.json`, `written.json` | Written by `extract.mjs`. They are public: nothing private belongs in a label or a reason. |
| `preview.js` | Shows a draft on the page, in SPINE's own frame only. |

A visitor's page loads nothing from here: the last lines of `site.js` load `preview.js` only when the page is opened inside
SPINE's preview.
