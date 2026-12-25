// Words as the HTML this website writes them in. Used when a publication is put on the pages, and by SPINE's preview in the
// browser, so the preview breaks its lines where the website will.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const words = new Intl.Segmenter('th', { granularity: 'word' });

/** style: { phrases: Thai phrases that stay together on one line, names: [[name, its language]], loose: words outside phrases }.
 *  With phrases, Thai text is written as spans a line may break between; a phrase O2 wrote stays whole while the words have it. */
export function render(text, { phrases = [], names = [], loose = false } = {}) {
  return String(text).split('\n').map((line) => {
    let out = '', plain = '';
    const flush = () => { out += esc(plain); plain = ''; };
    const bounds = phrases.length ? [...words.segment(line)] : [];
    for (let at = 0; at < line.length;) {
      const name = names.find(([n]) => line.startsWith(n, at));
      if (name) { flush(); out += `<span lang="${name[1]}">${esc(name[0])}</span>`; at += name[0].length; continue; }
      if (!phrases.length) { const next = Math.min(line.length, ...names.map(([n]) => line.indexOf(n, at + 1)).filter((x) => x > at)); plain += line.slice(at, next); at = next; continue; }
      const b = bounds.findLast((x) => x.index <= at), piece = phrases.find((p) => line.startsWith(p, at)) ?? line.slice(at, b.index + b.segment.length);
      if (!piece.trim() || (loose && !phrases.includes(piece) && !/[\u0E00-\u0E7F]/.test(piece))) plain += piece;
      else { flush(); out += `<span class="ph">${esc(piece)}</span>`; }
      at += piece.length;
    }
    flush();
    return out;
  }).join('<br>');
}
