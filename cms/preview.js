/* O2: SPINE's preview of this page. Loaded only when the page is opened as ?spine-preview=1 inside SPINE's Website > Texts
   (the last lines of site.js). SPINE sends the drafts and the text being typed; they are shown here, in this frame only, and
   nothing is saved or sent anywhere. Each text is found by its key (data-cms). */
import { render } from './kit/render.mjs';

const ORIGINS = ['https://spine.o2-designstudio.com', 'http://127.0.0.1:4400', 'http://localhost:4400', 'http://127.0.0.1:4410', 'http://localhost:4410'];
const d = document, root = d.documentElement, lang = root.lang.slice(0, 2), all = (sel, el = d) => [...el.querySelectorAll(sel)];
let from = null, focused = null, drafts = {}, turn = 0;

/* a sheet of its own: the page allows no style written into it */
const css = new CSSStyleSheet();
css.replaceSync(`.opening{display:none!important}
html[data-intro] :is(.hero__layer--field img,.hero__layer--near img,.hero__eyebrow,.hero__line,.hero__title){animation-play-state:running!important}
[data-spine-focus]{outline:3px solid #e0262b!important;outline-offset:3px!important;border-radius:2px}
.skip[data-spine-focus]{top:1rem}
.rv{opacity:1!important;translate:none!important;clip-path:none!important}`);
d.adoptedStyleSheets = [...d.adoptedStyleSheets, css];

/* The words of an element are a run of its children; an icon or a small tag beside them stays where it is. */
const isPhrase = (n) => n.nodeName === 'SPAN' && !n.children.length && n.className === 'ph', isName = (n) => n.nodeName === 'SPAN' && !n.children.length && !n.classList.length && n.hasAttribute('lang');
const textish = (n) => n.nodeType === 3 || /^W?BR$/.test(n.nodeName) || isPhrase(n) || isName(n), tidy = (s) => s.replace(/\s+/g, ' ').trim();
function textPlace(el) {
  const box = el.querySelector('.roll__t') ?? el, kids = [...box.childNodes].filter((n) => n.nodeType === 1 || n.nodeType === 3), speaks = (n) => textish(n) && tidy(n.textContent);
  const run = kids.slice(kids.findIndex(speaks), kids.findLastIndex(speaks) + 1), html = run.map((n) => n.cloneNode(true));
  if (!run.length) return null;
  const phrases = run.filter((n) => n.nodeType === 1 && isPhrase(n)).map((n) => tidy(n.textContent)).sort((a, b) => b.length - a.length), names = run.filter((n) => n.nodeType === 1 && isName(n)).map((n) => [tidy(n.textContent), n.lang]).sort((a, b) => b[0].length - a[0].length);
  const style = { phrases, names, loose: run.some((n) => n.nodeType === 3 && tidy(n.nodeValue)) }, lead = /^\s*/.exec(run[0].textContent)[0], trail = /\s*$/.exec(run.at(-1).textContent)[0];
  let nodes = run, shown;
  return {
    key: el.dataset.cms, el, words: tidy(run.map((n) => (n.nodeName === 'BR' ? ' ' : n.textContent)).join('')),
    put(words) {
      if (words === shown) return;
      shown = words;
      const t = d.createElement('template');
      if (words === undefined) t.content.append(...html.map((n) => n.cloneNode(true))); else t.innerHTML = render(words, style);
      const next = [...t.content.childNodes];
      if (words !== undefined) { next.unshift(d.createTextNode(lead)); next.push(d.createTextNode(trail)); }
      nodes[0].before(...next); nodes.forEach((n) => n.remove()); nodes = next;
    },
  };
}
const attrPlace = (by, real) => (el) => { const was = el.getAttribute(real); return { key: el.getAttribute(by), el, attr: real, words: was, put(words) { el.setAttribute(real, words ?? was); } }; };
const places = [...all('[data-cms]').map(textPlace), ...all('[data-cms-alt]').map(attrPlace('data-cms-alt', 'alt')), ...all('[data-cms-label]').map(attrPlace('data-cms-label', 'aria-label'))].filter(Boolean);
const said = new Map(places.map((p) => [p.key, p.words])), made = all('[data-cms-says]').map((el) => [el, el.dataset.cmsSays, el.getAttribute('aria-label')]);
function show() {
  for (const p of places) p.put(drafts[p.key]);
  for (const [el, says, was] of made) { const keys = [...says.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]); el.setAttribute('aria-label', keys.some((k) => k in drafts) ? says.replace(/\{([^{}]+)\}/g, (m, k) => drafts[k] ?? said.get(k) ?? m) : was); }
}

const seen = (el) => { const b = el.getBoundingClientRect(); return b.width > 2 && b.height > 2 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[hidden],[inert],dialog:not([open]),details:not([open]) > :not(summary)'); };
/* the photograph a description belongs to: some pages lay a photograph over another, or draw it in layers */
const at = (key) => places.filter((p) => p.key === key).sort((a, b) => !!a.attr - !!b.attr);
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
/** Brings a text into view: opens the panel or the menu it is in, and closes one that is in the way. */
async function reach(key) {
  const list = at(key), open = d.querySelector('dialog[open]');
  if (open && !list.some((p) => open.contains(p.el))) { open.querySelector('[data-sheet-close]')?.click(); await wait(450); }
  if (d.querySelector('dialog[open]') && list.some((p) => p.el.closest('dialog[open]'))) return;
  if (list.some((p) => seen(p.el) && !p.el.closest('dialog'))) return;
  for (const p of list) {
    const panel = p.el.closest('dialog'), fold = p.el.closest('details');
    if (panel) { d.querySelector(`[data-sheet-open="${panel.id}"]`)?.click(); await wait(560); } else if (fold) fold.open = true; else continue;
    if (seen(p.el)) return;
  }
}
async function focusOn(key) {
  const me = ++turn, again = key === focused;
  if (!again) all('details.menu[open]').forEach((x) => { x.open = false; });
  focused = key;
  if (key && !again) { await reach(key); if (me !== turn) return; }
  all('[data-spine-focus]').forEach((x) => x.removeAttribute('data-spine-focus'));
  if (!key) return;
  const list = at(key), hit = list.find((p) => seen(p.el) && (!d.querySelector('dialog[open]') || p.el.closest('dialog[open]')));
  if (hit) { hit.el.setAttribute('data-spine-focus', ''); if (!again) hit.el.scrollIntoView({ block: 'center', behavior: 'instant' }); }
  parent.postMessage({ type: 'spine:focus', key, found: list.length > 0, shown: !!hit }, from);
}
window.addEventListener('message', (e) => {
  if (e.source !== parent || !ORIGINS.includes(e.origin) || e.data?.type !== 'spine:preview') return;
  const { content, focus } = e.data;
  from = e.origin; drafts = {};
  for (const [k, w] of Object.entries(content ?? {})) if (typeof w?.[lang] === 'string') drafts[k] = w[lang];
  show();
  void focusOn(typeof focus === 'string' ? focus : null);
});
parent.postMessage({ type: 'spine:ready' }, '*');
