// Pankao's part of the kit: its pages, and how a text is read from them and written back.
//
// The pages themselves are the master copy (this branch is what GitHub Pages serves). The words stand in en/ and th/, each
// text with its key (data-cms="..."); texts.mjs lists the keys for SPINE, with what is locked and why. The Chinese pages
// carry the same keys, so a sentence is easy to find there, but SPINE writes English and Thai only: zh/ is never touched.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { escAttr, escText } from './kit/html.mjs';
import { byHand, headOf, marked, setMarked, shapeOf, splice } from './kit/marks.mjs';
import { NEVER } from './never.mjs';
import { TEXTS } from './texts.mjs';

export const BASE = '/pankao-review', LANGS = ['en', 'th'], WRITTEN = 'cms/written.json';
/** [name in the keys, folder, name in SPINE] */
export const PAGES = [
  ['home', '', 'Home'], ['products', 'products/', 'Products'], ['process', 'process/', 'Process'], ['about', 'about/', 'About'], ['contact', 'contact/', 'Contact'],
  ['products-rice-vermicelli', 'products/rice-vermicelli/', 'Rice vermicelli'], ['products-rice-sticks', 'products/rice-sticks/', 'Rice sticks'], ['products-rice-flakes', 'products/rice-flakes/', 'Rice flakes'],
  ['products-brown-rice-noodles', 'products/brown-rice-noodles/', 'Brown-rice noodles'], ['products-mr-noodles', 'products/mr-noodles/', 'Mr. Noodles'],
];
const file = (l, dir) => `${l}/${dir}index.html`, WORDS = LANGS.flatMap((l) => PAGES.map((p) => [file(l, p[1]), l, p]));
// what a publication may never change, watched as it stands
const REST = ['site.js', 'site.css', 'index.html', '404.html', ...PAGES.map((p) => file('zh', p[1]))], FILES = [...WORDS.map((w) => w[0]), ...REST];
const CHINESE = '. English and Thai only: the Chinese page keeps its own words';
export const STUCK = 'O2 wrote it with a link or other markup inside, so O2 changes it.';
const KEYS = new Set(TEXTS.flatMap((t) => t[2].map((x) => x[0]))), longest = (w) => Math.max(...Object.values(w).map((x) => [...x].length));
/** How O2 wrote the texts that hold more than plain words (Thai phrases kept on one line), page by page. */
export const written = (root) => (existsSync(path.join(root, WRITTEN)) ? JSON.parse(readFileSync(path.join(root, WRITTEN), 'utf8')) : {});
/** Where a text shows best: a noodle's own page before the panel on the home page that says the same. */
const best = (on) => (on.includes('home') && on.find((p) => p.startsWith('products-'))) || on[0];
const whereOf = (on) => { const n = PAGES.filter(([id]) => on.includes(id)).map((p) => p[2]); return n.length === PAGES.length ? 'Every page' : n.length === 1 ? `${n[0]} page` : `${n.slice(0, -1).join(', ')} and ${n.at(-1)} pages`; };

export const site = {
  name: 'Pankao', url: 'https://mpc0367.github.io/pankao-review/', schema: 'pankao.content/1', forbid: NEVER,
  files: () => FILES,
  build() { /* the pages are kept as they are served: nothing to make */ },
  read(root) {
    const source = Object.fromEntries(FILES.map((f) => [f, readFileSync(path.join(root, f), 'utf8')])), said = new Map(), fields = [], content = {};
    const add = (key, l, id, words, stuck) => { const s = said.get(key) ?? said.set(key, { on: { en: [], th: [] }, words: { en: new Set(), th: new Set() }, stuck: false }).get(key); s.words[l].add(words); s.stuck ||= !!stuck; if (!s.on[l].includes(id)) s.on[l].push(id); };
    for (const [f, l, [id]] of WORDS) {
      for (const u of marked(source[f])) if (u.key) add(u.key, l, id, u.words, u.stuck);
      for (const [what, r] of Object.entries(headOf(source[f]))) add(`seo.${id}.${what}`, l, id, r.words);
    }
    for (const [tab, section, texts] of TEXTS) for (const [key, label, room] of texts) {
      const s = said.get(key);
      if (!s) continue;
      const langs = LANGS.filter((l) => s.on[l].length), on = [...new Set(langs.flatMap((l) => s.on[l]))], seo = tab === 'SEO';
      content[key] = Object.fromEntries(langs.map((l) => [l, [...s.words[l]][0]]));
      const lock = typeof room === 'string' ? room : s.stuck ? STUCK : langs.some((l) => s.words[l].size > 1) ? 'It reads differently in two places of the website. O2 puts that right first.' : null;
      const paths = Object.fromEntries(langs.map((l) => [l, `${BASE}/${l}/${PAGES.find(([id]) => id === best(s.on[l]))[1]}`]));
      fields.push({
        key, kind: seo ? 'seo' : 'text', type: seo ? key.split('.').at(-1) : 'line', tab, section, where: (seo ? 'What Google and a shared link show' : whereOf(on)) + (lock ? '' : CHINESE), label, paths, langs,
        maxLen: Math.max(typeof room === 'number' ? room : 0, longest(content[key])), required: true, ...(lock ? { editable: false, protectReason: lock } : {}),
      });
    }
    return { pages: PAGES.map(([id, dir]) => ({ id, en: `en/${dir}index.html`, th: `th/${dir}index.html` })), files: FILES, source, fields, content, facts: {} };
  },
  write(root, words) {
    const how = written(root);
    for (const [f, l, [id]] of WORDS) {
      const was = readFileSync(path.join(root, f), 'utf8'), want = (k) => words.get(k)?.[l];
      let html = setMarked(was, want, how[f]);
      const { title, description } = headOf(html), t = want(`seo.${id}.title`), d = want(`seo.${id}.description`);
      html = splice(html, [...(t !== undefined && t !== title.words ? [[title.start, title.end, escText(t)]] : []), ...(d !== undefined && d !== description.words ? [[description.start, description.end, escAttr(d)]] : [])]);
      if (html !== was) writeFileSync(path.join(root, f), html);
    }
    this.build(root);
  },
  /** After somebody changed the pages by hand: how the texts with more than plain words are written now. */
  tidy(root) {
    const how = written(root), now = {};
    for (const [f] of WORDS) { const p = byHand(readFileSync(path.join(root, f), 'utf8'), how[f]); if (Object.keys(p).length) now[f] = p; }
    const text = JSON.stringify(now, null, 1) + '\n', at = path.join(root, WRITTEN);
    if (!existsSync(at) || readFileSync(at, 'utf8') !== text) writeFileSync(at, text);
    return { moved: [], gone: [] };
  },
  /** A page with its listed words taken out; every other file as it stands. */
  shape: (root, f, source) => (WORDS.some((w) => w[0] === f) ? shapeOf(source, KEYS, true) : source),
  pictureProblem: () => 'photographs of this website are not changed in SPINE',
};
