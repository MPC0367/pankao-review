// node cms/test.mjs: the kit's checks (cms/kit/test-site.mjs), and Pankao's own. 1/3, 2/3, 3/3: a third of them.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { escText } from './kit/html.mjs';
import { marked, styleOf } from './kit/marks.mjs';
import { render } from './kit/render.mjs';
import { publish, runExtract } from './kit/publish.mjs';
import { checkWords } from './kit/words.mjs';
import { check, copyOf, pub, testSite } from './kit/test-site.mjs';
import { htmlFiles, remove } from './remove.mjs';
import { PAGES, STUCK, WRITTEN, site } from './site.mjs';
import { TEXTS } from './texts.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
testSite(ROOT, site);
const r = site.read(ROOT), by = new Map(r.fields.map((f) => [f.key, f])), open = r.fields.filter((f) => f.editable !== false), listed = TEXTS.flatMap((t) => t[2]);
const using = (say, fn) => check(say, () => { const dir = copyOf(ROOT); try { fn(dir, (f) => readFileSync(path.join(dir, f), 'utf8')); } finally { rmSync(dir, { recursive: true, force: true }); } });
const go = (dir, changes) => { const x = publish(dir, site, pub(changes)); assert.equal(x.status, 'built', JSON.stringify(x)); assert.deepEqual(x.refused, []); return x; };
const page = (l, dir) => `${l}/${dir}index.html`, keysOf = (html) => marked(html).filter((u) => u.key).map((u) => u.key);

check('every text on the pages is named in cms/texts.mjs, every name is on a page, and no text is locked by accident', () => {
  const names = new Set(listed.map((x) => x[0])), on = new Set(['en', 'th'].flatMap((l) => PAGES.flatMap((p) => keysOf(r.source[page(l, p[1])]))));
  assert.equal(names.size, listed.length, 'a key is named twice');
  assert.deepEqual([...on].filter((k) => !names.has(k)), [], 'on a page, not in texts.mjs');
  assert.deepEqual([...names].filter((k) => !on.has(k) && !k.startsWith('seo.')), [], 'in texts.mjs, on no page');
  for (const [key, , room] of listed) { assert.ok(room, `${key} has neither a length nor a reason`); if (by.get(key).protectReason !== STUCK) assert.equal(by.get(key).editable === false, typeof room === 'string', `${key} ${by.get(key).protectReason ?? ''}`); }
});
check('the three languages carry the same keys, page by page (the Thai page alone also spells out the name Mr. Noodles in Thai)', () => {
  for (const [id, dir] of PAGES) { const en = keysOf(r.source[page('en', dir)]).sort().join(' '); for (const l of ['th', 'zh']) assert.equal(keysOf(r.source[page(l, dir)]).filter((k) => k !== 'products-mr-noodles.003').sort().join(' '), en, `${id} (${l})`); }
});
const LOCKED = `shared.003 shared.004 shared.015 shared.063 shared.065 frame.012 contact.007 contact.009 contact.011 about.003 about.010 home.017 products.002
  process.002 process.010 process.027 seo.process.description seo.products-rice-sticks.description frame.001 frame.004 frame.011 frame.013 shared.014 shared.016 shared.046
  shared.055 home.007 home.024 home.041 about.006 about.008 about.013 contact.002 contact.005 products-mr-noodles.001 seo.contact.description
  products-rice-sticks.003 products-rice-sticks.004 products-brown-rice-noodles.002 products-rice-vermicelli.003 products-rice-vermicelli.005 products-rice-vermicelli.006
  products-rice-flakes.003 products-rice-flakes.006 home.003 home.028 about.002 home.022 process.030 process.031 process.032 shared.054 home.005 home.016 seo.home.description
  home.020 products.006 shared.050 shared.052 seo.products-mr-noodles.description home.033 shared.021`.split(/\s+/);
check('the texts named here are locked: facts, places, offers, brands, contact details and review labels that wait for Pankao (it goes by key and reads no words)', () => {
  assert.equal(new Set(LOCKED).size, LOCKED.length);
  for (const k of LOCKED) { assert.equal(by.get(k)?.editable, false, k); assert.ok(by.get(k).protectReason, k); }
});
check('every open text says that the Chinese page keeps its own words, and the menu words have the room of a tablet held upright', () => {
  for (const f of open) assert.ok(f.where.endsWith('English and Thai only: the Chinese page keeps its own words'), f.key);
  for (const f of r.fields) if (f.editable === false) assert.doesNotMatch(f.where, /Chinese/, f.key);
  // one length for both languages: two Thai words are longer than the room an English one has
  for (const [k, n] of [['frame.005', 11], ['frame.006', 11], ['frame.007', 13], ['frame.008', 12], ['frame.009', 11]]) assert.ok(by.get(k).maxLen <= Math.max(n, ...Object.values(r.content[k]).map((w) => [...w].length)), k);
});
const long = { key: 'x', maxLen: 400 }, no = (l, w) => checkWords(long, l, w, site);
check('claims this website may not make are refused, whatever way they are typed', () => {
  const en = `100% rice noodles|Noodles of 100 % rice|100 percent rice|100 per cent rice|one hundred percent rice|one hundred per-cent rice|a hundred PER  CENT rice|１００％ rice|pure rice|purely rice|nothing but rice|rice only|pure-rice noodles|all rice, nothing else|It is all rice.|all rice—nothing else|made only from rice|Made entirely of rice
    |gluten free|Gluten-free noodles|GLUTEN FREE|allergen free|No allergens|safe for allergies|hypoallergenic|no preservatives|preservative-free|free of additives|no additive|organic rice|Orgánic
    |Best price|Prices on request|Pricing|From THB 20|20 baht|twenty baht|Twenty Bahts a pack|USD only|five dollars|$ and up|€ welcome|฿ only|Order now|order online|Buy now|BUY  NOW|Shop online|Add to cart|Checkout|In stock
    |HACCP and GMP|H.A.C.C.P.|H A C C P|GMPs|cGMP|G.M.P. factory|GMP-certified|ISO|ISO-22000|ISO 22000|ISO22000|ISO/IEC|I.S.O.|FSSC 22000|FSSC-22000|F.S.S.C.|BRC|BRCGS|FDA approved|F.D.A.|Thai FDA|Halal noodles|Hálal|ha\u00adlal|ha\u200blal|Kosher|Certified|certificate|Certification|certificates|ｃertified
    |since 1998|Since ๒๕๔๑|over 20 years|10 tonnes a day|3 mm wide|½ of it|Ⅳ|① noodle|two×2`.split(/\n?\s*\|/).map((w) => w.trim());
  const th = `เส้นข้าวล้วน|ข้าว 100%|ข้าวร้อยเปอร์เซ็นต์|ข้าวหนึ่งร้อยเปอร์เซ็นต์|ร้อยเปอร์เซนต์|ร้อยละร้อย|ราคาพิเศษ|ยี่สิบบาท|ถุงละ ๒๐|สั่งซื้อได้เลย|สั่งเลย|ซื้อเลยวันนี้|หยิบใส่ตะกร้า|รับชำระเงินปลายทาง
    |ปลอดกลูเตน|ไม่มีกลูเตน|ไม่มีสารก่อภูมิแพ้|คนแพ้อาหารทานได้|ไม่ใส่สารกันบูด|ไม่มีวัตถุกันเสีย|ปราศจากสารกันเสีย|ไม่มีวัตถุเจือปนอาหาร|ข้าวออร์แกนิก|ข้าวออร์แกนิค|ทำจากข้าวเท่านั้น
    |รับรองฮาลาล|ฮาลาล|ใบรับรอง|ได้รับการรับรอง|ผ่านการรับรอง|อย.|ผ่าน อย.|มาตรฐานอย.|เครื่องหมาย อย.|เครื่องหมายอย.|เลข อย. ครบ|อ.ย.|อ. ย.|ได้ อย.|ได้อย.|ได้รับอย.|ผ่าน อย แล้ว|มอก.|มาตรฐาน มอก.|มาตรฐานมอก.|มี มอก
    |ตั้งแต่ปี 2541|ตั้งแต่ปี ๒๕๔๑|กำลังการผลิต 10 ตัน`.split(/\n?\s*\|/).map((w) => w.trim());
  for (const [l, list] of [['en', en], ['th', th]]) for (const w of list) assert.match(no(l, w) ?? 'taken', /this website never|has no figure/, `${l}: ${w}`);
  // the Thai sara am in its two pieces, and with its tone mark in between, is the same letter
  for (const w of ['รับช\u0e4d\u0e32ระเงิน', 'รับชำระเงิน']) assert.match(no('th', w) ?? 'taken', /never states a price/, w);
});
check('ordinary sentences are not refused', () => {
  for (const w of ['Priceless work', 'Rice noodles for your brand', 'Thai rice noodles', 'Only the noodle you ask for', 'All rice noodles', 'All rice-noodle families', 'Choose only from rice noodles', 'A dish made with rice noodles', 'Check out our noodles', 'In order to begin, write to us', 'The chefs scoop noodles', 'Isolated from damp', 'Is our noodle right for you?', 'A recent idea', 'Percy’s café', 'Noodles – and more', 'Discuss OEM manufacturing']) assert.equal(no('en', w), null, w);
  for (const w of ['เส้นข้าวสำหรับแบรนด์ของคุณ', 'อร่อย.', 'ใช้น้ำน้อย.', 'ค่อย ๆ ปล่อย.', 'หมอกยามเช้า', 'อยากคุยกับเรา', 'น้ำซุปใส', 'กลิ่นหมอก.', 'ทำเส้นอย่างที่คุณต้องการ', 'เส้นจากข้าวไทย']) assert.equal(no('th', w), null, w);
  for (const x of open) for (const l of x.langs) assert.equal(checkWords(x, l, r.content[x.key][l], site), null, `${x.key} (${l})`);
});
// From here on the expected words are read from the pages as they are: whatever was typed in SPINE, these say the same.
const other = (key, a, b) => (Object.values(r.content[key]).includes(a) ? b : a), pick = (key, en, th) => ({ key, en: other(key, ...en), th: other(key, ...th) });
using('a text that stands on several pages changes on all of them, and the Chinese pages stay as they are', (dir, file) => {
  const zh = PAGES.map((p) => file(page('zh', p[1]))), c = pick('frame.006', ['Noodle list', 'Noodle menu'], ['รายการเส้น', 'เส้นของเรา']), x = go(dir, [c]);
  assert.equal(x.pages.length, 20);
  for (const l of ['en', 'th']) for (const [, d] of PAGES) { const on = marked(file(page(l, d))).filter((u) => u.key === 'frame.006'); assert.ok(on.length); for (const u of on) assert.equal(u.words, c[l]); }
  assert.deepEqual(PAGES.map((p) => file(page('zh', p[1]))), zh);
});
using('the headline changes in its two lines and in what a screen reader says; a label with a number keeps the number', (dir, file) => {
  const a = pick('home.004a', ['Noodles & more', 'Noodles & you'], ['เส้นข้าวไทยแท้', 'เส้นข้าวไทยของเรา']), b = pick('home.040', ['Ring the office', 'Ring us'], ['โทรหาเรา', 'โทรหาทีมงาน']);
  const lines = marked(file('th/index.html')).find((u) => u.key === 'home.004a');
  go(dir, [a, b]);
  const says = marked(file('en/index.html')).filter((u) => u.says).map((u) => u.words);
  assert.ok(says.includes(`${a.en} ${r.content['home.004b'].en}`), says.join(' / '));
  assert.ok(says.includes(`${b.en}: ${r.content['shared.063'].en}`), says.join(' / '));
  assert.ok(file('en/index.html').includes(`aria-hidden="true">${escText(a.en)}</span>`));
  // Thai words may break between, not inside: written the way the line was written before
  assert.equal(marked(file('th/index.html')).find((u) => u.key === 'home.004a').html, render(a.th, styleOf(JSON.parse(file(WRITTEN))['th/index.html']?.['home.004a#1']?.html ?? '')), lines.html);
});
using('a page changed by hand wins: its words are read again, and old ones do not come back', (dir, file) => {
  const f = 'th/index.html', key = 'home.032', quiet = console.log, was = r.content[key], hand = '<span class="ph">เส้นดี</span><span class="ph">จากมือเรา</span>', at = () => marked(file(f)).find((u) => u.key === key);
  go(dir, [pick(key, ['A noodle finder', 'A dish finder'], ['หาเส้นของคุณ', 'หาเมนูของคุณ'])]);
  const now = at();
  writeFileSync(path.join(dir, f), file(f).slice(0, now.start) + hand + file(f).slice(now.end));
  console.log = () => {}; try { runExtract(dir, site, ['--write']); } finally { console.log = quiet; }
  assert.equal(site.read(dir).content[key].th, 'เส้นดีจากมือเรา');
  assert.equal(JSON.parse(file(WRITTEN))[f][`${key}#1`].words, 'เส้นดีจากมือเรา');
  go(dir, [{ key, ...was }]);
  go(dir, [{ key, en: other(key, 'A noodle finder', 'A dish finder'), th: 'เส้นดีจากมือเรา' }]);
  assert.equal(at().html, hand, 'as it was written by hand');
});
using('a text O2 wrote with a link or italics inside is locked, with the reason, and the others go on', (dir, file) => {
  const f = 'en/index.html', quiet = console.log, [key, link] = ['home.032', 'home.031'];
  let html = file(f);
  for (const [k, w] of [[key, 'Find a <em>noodle</em> by the dish'], [link, 'Thai <a href="/pankao-review/en/products/">dishes</a> here']]) { const u = marked(html).find((x) => x.key === k); html = html.slice(0, u.start) + w + html.slice(u.end); }
  writeFileSync(path.join(dir, f), html);
  console.log = () => {}; try { runExtract(dir, site, ['--write']); } finally { console.log = quiet; }
  const now = site.read(dir), got = new Map(now.fields.map((x) => [x.key, x]));
  for (const k of [key, link]) { assert.equal(got.get(k).editable, false, k); assert.equal(got.get(k).protectReason, STUCK); }
  assert.equal(now.content[key].en, 'Find a noodle by the dish');
  assert.equal(now.fields.filter((x) => x.editable !== false).length, open.filter((x) => x.key !== key && x.key !== link).length);
  const x = publish(dir, site, pub([{ key, en: 'Taken away', th: 'หายไป' }, pick('home.042', ['Every way to reach us', 'Ways to reach us'], ['ติดต่อได้ทุกทาง', 'ทางติดต่อเรา'])]));
  assert.equal(x.status, 'built', JSON.stringify(x)); assert.deepEqual(x.published, ['home.042']); assert.equal(x.refused[0].reason, 'locked');
  assert.ok(file(f).includes('Find a <em>noodle</em> by the dish') && file(f).includes('dishes</a> here'));
});
using('the second way back takes the editor off and keeps every word', (dir, file) => {
  go(dir, [pick('home.031', ['Dishes of ours', 'Our dishes'], ['เมนูของเรา', 'เมนูแนะนำ'])]);
  const list = htmlFiles(dir), was = list.map((f) => file(f).replace(/ data-cms(-alt|-label|-says)?="[^"]*"/g, '')), js = file('site.js');
  assert.ok(remove(dir) > 1000);
  assert.deepEqual(list.map(file), was);
  assert.ok(!list.some((f) => file(f).includes('data-cms')));
  assert.ok(js.startsWith(file('site.js')) && !/spine/i.test(file('site.js')));
  for (const gone of ['cms', 'content', '.github/workflows/cms-refresh.yml']) assert.ok(!existsSync(path.join(dir, gone)), gone);
});
check('every page under en/, th/ and zh/ is one this editor knows', () => {
  assert.deepEqual(htmlFiles(ROOT), ['en', 'th', 'zh'].flatMap((l) => PAGES.map((p) => page(l, p[1]))).sort(), 'add the page to PAGES in cms/site.mjs, or take it out there');
});
check('a visitor’s page loads nothing of this folder: every page has its one script, and that one asks for the preview only inside SPINE', () => {
  for (const f of r.files) if (/^(en|th|zh)\//.test(f)) {
    assert.deepEqual([...r.source[f].matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]), ['/pankao-review/site.js'], f);
    assert.doesNotMatch(r.source[f], /(?:src|href)="[^"]*\/(?:cms|content)\//, f);
    // the one script written into the page is allowed by its fingerprint: it must stand as it was
    const inline = /<script>([\s\S]*?)<\/script>/.exec(r.source[f])[1];
    assert.ok(r.source[f].includes(`'sha256-${createHash('sha256').update(inline).digest('base64')}'`), f);
  }
  assert.equal(r.source['site.js'].split('cms/preview.js\'').length - 1, 1);
  assert.match(r.source['site.js'], /if \(window\.parent === window \|\| !me \|\| !\/\[\?&\]spine-preview=1/);
});
