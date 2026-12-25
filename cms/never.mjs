// What a text changed in SPINE may never say on this website, checked before anything is published.
// The words are first made plain, so another way of typing them is no way around: wide and small letters and figures, accents,
// marks nobody sees, the Thai sara am in its two pieces, any kind of dash or space.
export const plain = (s) => String(s).normalize('NFKC').normalize('NFD').replace(/(?<=\p{Script=Latin}\p{M}*)\p{M}/gu, '').normalize('NFC')
  .replace(/[\p{Default_Ignorable_Code_Point}\u200b]/gu, '').replace(/\u0e4d([\u0e48-\u0e4b]?)\u0e32/g, '$1\u0e33').replace(/[\p{Pd}\u2212]/gu, '-').replace(/\s+/g, ' ');
const rule = (re, say) => ({ re: { exec: (v) => re.exec(plain(v)) }, say });
// letters of a short name, with or without points or dashes between them
const short = (s) => '(?<![abd-z])' + [...s].join('[.\\-_/ ]*');

export const NEVER = [
  rule(new RegExp([
    'per[- ]?cent', '%', 'เปอร์?เซ็?น', 'ร้อยละ', 'pure(?:ly)?[- ]rice', 'nothing but rice', 'rice only', '\\ball[- ]rice(?= ?(?:[,.;:!)]|-(?!noodle|vermicelli|stick|flake)|$))',
    '\\b(?:only|solely|entirely|wholly|purely|just) (?:from|of|with) rice(?![- ](?:noodle|vermicelli|stick|flake))', 'ข้าวล้วน', 'จากข้าวเท่านั้น', '纯米',
  ].join('|'), 'i'), 'this website never says a noodle is all rice, or how much of it is'),
  rule(new RegExp([
    '\\bpric(?:e|es|ed|ing|elist)\\b', '\\badd to (?:cart|basket)', '\\b(?:buy|order|shop) (?:it )?(?:now|online|today)\\b', '\\bcheckout\\b', '\\bin stock\\b', '\\b(?:thb|usd|bahts?|dollars?)\\b', '\\p{Sc}',
    'ราคา', 'บาท', 'ตะกร้า', 'สั่งซื้อ', 'สั่งเลย', 'ซื้อเลย', 'ชำระเงิน', '价格', '购物车', '泰铢',
  ].join('|'), 'iu'), 'this website never states a price or sells online'),
  rule(new RegExp([
    short('gmp'), short('haccp'), short('fssc'), '\\bbrc', '(?<![a-z])f[.\\-_/]*d[.\\-_/]*a(?![a-z]{3})', '(?<![a-z])i[.\\-_/]*s[.\\-_/]*o(?!l)', 'halal', 'kosher', 'certif',
    'ฮา?ลาล', 'รับรอง', '(?<!ห)มอก(?=[.\\s]|$)', '(?:^|[\\s(])อย(?=[\\s)]|$)', 'อ\\. ?ย', 'ได้ ?อย\\.',
    // "อย." with nothing between, but not the end of an ordinary word (อร่อย น้อย ปล่อย)
    '(?<!(?:[กคซดตถทปฝพมรลสห][่-๋]?|[ขนยว][่-๋]))อย\\.', '清真', '认证',
  ].join('|'), 'i'), 'this website never names a certificate or an approval before Pankao confirms it'),
  rule(/gluten|allerg|preservative|additive|organic|กลูเตน|ภูมิแพ้|แพ้อาหาร|สารกันบูด|กันเสีย|เจือปน|ออร์แกนิ[กค]/i, 'this website never makes a claim about allergy or additives before Pankao confirms it'),
  // as typed too: a Roman numeral made plain is only letters
  { re: { exec: (v) => /\p{N}/u.exec(v) ?? /\p{N}/u.exec(plain(v)) }, say: 'a text changed here has no figure: a year, an amount or a size needs Pankao’s confirmation, and O2 puts it on the page' },
];
