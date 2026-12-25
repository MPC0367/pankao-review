# SPINE's inbox for this website

This branch (`cms-inbox`) is where SPINE (O2's back office, Website > Texts > Publish) sends changes to the website's
texts. Nothing here is the website: the website is `gh-pages`.

- `inbox/queue/<id>.json`: a publication from SPINE, waiting: the texts to change, each with the words it was typed on.
  SPINE adds one file per Publish and never changes it.
- `inbox/results/<id>.json`: the website's answer: built (and the revision), or why a change was refused.
- `.github/workflows/cms-publish.yml`: takes every waiting publication, oldest first, checks it against the pages on
  `gh-pages`, puts the new words on them (`cms/build.mjs` on `gh-pages`), commits a new revision to `gh-pages`, asks GitHub
  Pages to publish it, waits until the website shows it and writes the answer here. If that fails the run is red, nothing is
  answered and the publication waits; when the cause is gone, press Re-run.

Its source is `cms/cms-inbox/` on `gh-pages`: change it there, then copy it onto this branch. Do not delete the branch.
