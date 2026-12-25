// The second way back: takes this editor off the website and keeps every word that is on the pages now, also those typed in
// SPINE and those changed by hand since.
//   node cms/remove.mjs            says what it would do
//   node cms/remove.mjs --write    the keys go off the pages, the preview's lines out of site.js, and cms/, content/ and the
//                                  workflow go. Look at the difference, commit it and push it.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MARK = / data-cms(?:-alt|-label|-says)?="[^"]*"/g, LOADER = '\n// Inside SPINE\'s preview frame (?spine-preview=1)';
export const htmlFiles = (root) => ['en', 'th', 'zh'].flatMap((l) => readdirSync(path.join(root, l), { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => `${l}/${f.split(path.sep).join('/')}`)).sort();
export function remove(root) {
  let marks = 0;
  for (const f of htmlFiles(root)) {
    const was = readFileSync(path.join(root, f), 'utf8'), now = was.replace(/<[a-z][^<>]*>/gi, (tag) => tag.replace(MARK, () => { marks++; return ''; }));
    if (now !== was) writeFileSync(path.join(root, f), now);
  }
  const at = path.join(root, 'site.js'), js = readFileSync(at, 'utf8'), i = js.indexOf(LOADER);
  if (i >= 0) writeFileSync(at, js.slice(0, i));
  for (const f of ['content', '.github/workflows/cms-refresh.yml', 'cms']) rmSync(path.join(root, f), { recursive: true, force: true });
  for (const d of ['.github/workflows', '.github']) if (existsSync(path.join(root, d)) && !readdirSync(path.join(root, d)).length) rmSync(path.join(root, d), { recursive: true });
  return marks;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  if (process.argv.includes('--write')) console.log(`${remove(root)} keys taken off the pages; site.js, cms/, content/ and the workflow put right`);
  else console.log(`${htmlFiles(root).length} pages would lose their keys and keep their words; site.js its last lines; cms/, content/ and cms-refresh.yml would go. Add --write to do it`);
}
