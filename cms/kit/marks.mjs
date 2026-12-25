// For a website whose pages are kept as finished HTML. Every text SPINE lists carries its key on the page:
//   data-cms="key"        the words of the element itself (what stands beside them in it, an icon or a small tag, is kept)
//   data-cms-alt="key"    a photograph's description (alt)
//   data-cms-label="key"  what a screen reader says for the element (aria-label)
//   data-cms-says="{a}: {b}"  the aria-label is made of the words of these keys (a headline in two lines, "Office: 02 ...")
// This finds each text with its exact place in the source, and writes new words into that place only. How words are written
// as HTML is in render.mjs, which SPINE's preview uses too.
import { attr, classes, decode, escAttr, parse, walk } from './html.mjs';
import { render } from './render.mjs';

const clean = (s) => s.replace(/[ \t\r\n\f]+/g, ' ').trim();
export const textOf = (n) => (n.text != null ? (n.raw ? '' : decode(n.text)) : (n.children ?? []).map(textOf).join(''));
const wordsOnly = (n) => n.children.every((c) => c.text != null);
const isPhrase = (n) => n.name === 'span' && wordsOnly(n) && attr(n, 'class') === 'ph';
const isName = (n) => n.name === 'span' && wordsOnly(n) && !classes(n).length && attr(n, 'lang') !== null;
const isTextish = (n) => n.text != null || n.name === 'br' || n.name === 'wbr' || isPhrase(n) || isName(n);
const said = (n) => n.name !== 'br' && n.name !== 'wbr' && (n.text != null ? decode(n.text) : textOf(n)).trim() !== '';

export function attrRange(html, el, name) {
  const m = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(html.slice(el.start, el.openEnd));
  if (!m) return null;
  const at = el.start + m.index + m[0].length - 1 - (m[2] ?? m[3]).length;
  return [at, at + (m[2] ?? m[3]).length];
}
/** The run of an element's children that is its words: from the first piece of text to the last. */
function runOf(el) {
  const k = el.children, first = k.findIndex((c) => isTextish(c) && said(c)), last = k.findLastIndex((c) => isTextish(c) && said(c));
  return first < 0 || k.slice(first, last + 1).some((c) => !isTextish(c)) ? null : k.slice(first, last + 1);
}
const wordsOf = (run) => run.map((c) => (c.name === 'br' ? '\u0001' : c.name === 'wbr' ? '' : textOf(c))).join('').replace(/[ \t\r\n\f]+/g, ' ').replace(/ *\u0001 */g, '\n').trim();
/** How words were written: which Thai phrases stay together, which names say their language, whether words stand loose. */
export function styleOf(html) {
  const phrases = new Set(), names = new Map();
  let loose = false;
  for (const c of parse(html).children) {
    if (c.name && isPhrase(c)) phrases.add(clean(textOf(c)));
    else if (c.name && isName(c)) names.set(clean(textOf(c)), attr(c, 'lang'));
    else if (c.text != null && decode(c.text).trim()) loose = true;
  }
  return { phrases: [...phrases].filter(Boolean).sort((a, b) => b.length - a.length), names: [...names].filter(([n]) => n).sort((a, b) => b[0].length - a[0].length), loose };
}

/** Every marked text of a page, in order: { key, kind, words, start, end, html }. A text O2 wrote with other markup inside (a
 *  link, italics) is stuck: it is read, and nothing here can write it. */
export function marked(html, tree = parse(html)) {
  const out = [];
  for (const el of walk(tree)) {
    if (!el.name) continue;
    const key = attr(el, 'data-cms');
    if (key) {
      const run = runOf(el);
      // a link or italics inside: this text is left alone, and the others go on
      if (!run) { out.push({ key, kind: 'text', stuck: true, words: clean(textOf(el)) }); }
      else {
        const a = run[0], b = run.at(-1), start = a.text != null ? a.start + /^[ \t\r\n\f]*/.exec(a.text)[0].length : a.start, end = b.text != null ? b.end - /[ \t\r\n\f]*$/.exec(b.text)[0].length : b.end;
        out.push({ key, kind: 'text', words: wordsOf(run), start, end, html: html.slice(start, end) });
      }
    }
    for (const [by, real] of [['data-cms-alt', 'alt'], ['data-cms-label', 'aria-label']]) {
      const k = attr(el, by), r = k && attrRange(html, el, real);
      if (k && !r) out.push({ key: k, kind: real, stuck: true, words: '' });
      else if (k) out.push({ key: k, kind: real, words: clean(decode(html.slice(...r))), start: r[0], end: r[1], html: html.slice(...r) });
    }
    const says = attr(el, 'data-cms-says'), r = says && attrRange(html, el, 'aria-label');
    if (r) out.push({ says: decode(says), kind: 'says', words: clean(decode(html.slice(...r))), start: r[0], end: r[1], html: html.slice(...r) });
  }
  return out;
}

/** Replace pieces of a source: [[start, end, new text]]. */
export function splice(src, edits) {
  const out = [];
  let at = 0;
  for (const [a, b, s] of [...edits].sort((x, y) => x[0] - y[0])) {
    if (a < at) throw new Error('two changes in the same place');
    out.push(src.slice(at, a), s);
    at = b;
  }
  return out.join('') + src.slice(at);
}

/** The name of each place of a text on a page: the same key may stand on it more than once. */
export function places(html) {
  const seen = {};
  return marked(html).map((u) => ({ ...u, place: u.kind === 'text' ? `${u.key}#${(seen[u.key] = (seen[u.key] ?? 0) + 1)}` : null }));
}
export const fill = (says, now) => says.replace(/\{([^{}]+)\}/g, (m, k) => now.get(k) ?? m);
/** The page with new words. want(key): the new words, or undefined to leave a text as it is. written: how O2 wrote the texts
 *  that hold more than plain words, by place: { "key#1": { words, html } }. The old words come back exactly as they stood. */
export function setMarked(html, want, written = {}) {
  const list = places(html), edits = [], now = new Map(list.filter((u) => u.key).map((u) => [u.key, want(u.key) ?? u.words]));
  for (const u of list) {
    if (u.kind === 'says') { const v = fill(u.says, now); if (v !== u.words) edits.push([u.start, u.end, escAttr(v)]); continue; }
    const w = want(u.key), was = written[u.place];
    if (u.stuck || w === undefined || w === u.words) continue;
    edits.push([u.start, u.end, u.kind !== 'text' ? escAttr(w) : was?.words === w ? was.html : render(w, styleOf(was?.html ?? ''))]);
  }
  return edits.length ? splice(html, edits) : html;
}
/** The texts of a page that are not written the way setMarked would write them: somebody wrote them so by hand. */
export function byHand(html, written = {}) {
  const out = {};
  for (const u of places(html)) {
    if (u.kind !== 'text' || u.stuck) continue;
    const was = written[u.place];
    if (was && (was.words === u.words ? was.html === u.html : u.html === render(u.words, styleOf(was.html)))) out[u.place] = was;
    else if (u.html !== render(u.words, styleOf(''))) out[u.place] = { words: u.words, html: u.html };
  }
  return out;
}
/** The page with the words of the listed texts taken out: two versions with the same shape differ in nothing but those words. */
export function shapeOf(html, keys, seo) {
  const cut = marked(html).filter((u) => !u.stuck && (u.kind === 'says' || keys.has(u.key))).map((u) => [u.start, u.end, '']);
  if (seo) for (const r of Object.values(headOf(html))) cut.push([r.start, r.end, '']);
  return splice(html, cut);
}
/** The page's title and its description for search results: { title, description }, each { words, start, end }. */
export function headOf(html) {
  const all = [...walk(parse(html))], title = all.find((n) => n.name === 'title'), desc = all.find((n) => n.name === 'meta' && attr(n, 'name') === 'description');
  if (!title || !desc) throw new Error('a page without a title or a description');
  const r = attrRange(html, desc, 'content');
  return { title: { words: clean(decode(html.slice(title.openEnd, title.closeStart))), start: title.openEnd, end: title.closeStart }, description: { words: clean(decode(html.slice(...r))), start: r[0], end: r[1] } };
}
