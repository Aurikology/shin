/**
 * Whether the words in front of the camera are a bank card or an ID card. Those words are never sent and never kept
 * (Jamin, 2026-12-26). The phone asks this before anything leaves it; the server asks it again, for older builds.
 *
 * A wrong yes costs a shopper one more press; a wrong no sends a name and a number. So a title that is only ever
 * printed on a card is enough alone, unless a price is beside it, and anything a package could also say needs a second sign.
 */
// No lookbehind anywhere in here: iOS 16.0 to 16.3 cannot parse one, and the whole app would not start (D-372).
const word = (list) => new RegExp(`(?:^|[^\\p{L}])(?:${list})(?!\\p{L})`, 'imu');

const MONEY = /\$\s?\d|\d\s?\$|(?:^|[^\d.,/])\d{1,4}[.,]\d{2}(?![\d.,/])/m;
const CARD_GROUPS = /(?:^|\D)\d{4}[ -]+\d{4}[ -]+\d{4}[ -]+\d{4}(?!\d)|(?:^|\D)3[47]\d{2}[ -]+\d{6}[ -]+\d{5}(?!\d)/;
const THRU = word('valid thru|valid through|good thru|good through|valide? jusqu.?au?|expires end|expire fin|member since|membre depuis');
const MONTH_YEAR = /(?:^|[^\d/])(?:0[1-9]|1[0-2])\s?\/\s?\d{2}(?![\d/])/m;
const NETWORK = word('visa|master\\s?card|amex|american express|interac|debit|débit|discover');
/** Of those, the ones that are also plain words on a package ("Discover the taste"). */
const NETWORK_SURE = word('visa|master\\s?card|amex|american express|interac');
const BANK = word('bank|banque|rbc|td|bmo|cibc|scotiabank|desjardins|tangerine|simplii|wealthsimple|neo|chase|citi|capital one|wells fargo|credit union|caisse');

const CARD_TITLE = word("driver.?s?.? licen[cs]e|permis de conduire|health card|carte santé|carte sante|assurance maladie|social insurance|assurance sociale|social security|permanent resident|résident permanent|carte d.identité|carte étudiante|student card");
const MAYBE_TITLE = word('passport|passeport|identification card|identity card|photo card|carte-photo|citizenship|citoyenneté|nexus|licen[cs]e');
const FIELDS = [
  word('dob|ddn|date of birth|birth date|date de naissance|naissance'), word('sex|sexe'), word('hgt|height|haut|taille'), word('nationality|nationalité'),
  word('surname|given names?|prénoms?'), word('iss|issued|dél|délivré'), word('exp|expiry|expiration'), word('dd\\/ref|dd'),
];
const PASSPORT_CODE = /[A-Z]<<[A-Z]|<{5,}|[A-Z0-9]<[A-Z0-9]{3}[A-Z<]{6}/;
/** Nothing but a person's own document says these. */
const PERSON = word('dob|ddn|date of birth|birth date|date de naissance|surname|given names?|prénoms?');
/** Small print only a package carries. Beside it, the words a package could also say are not a card; a card's own number or title still is. */
const PACKAGE = word('ingr[ée]dients?|nutrition|net wt|net weight|poids net|best before|meilleur avant|made in|product of|produit d[eu]|fabriqué');

const luhn = (digits) => [...digits].reverse().reduce((sum, d, i) => {
  const n = Number(d) * (i % 2 === 1 ? 2 : 1);
  return sum + (n > 9 ? n - 9 : n);
}, 0) % 10 === 0;
const CARD_START = /^(?:4|5[1-5]|2[2-7]|6[0-8])/;
const isCardNumber = (d) => ((/^\d{16}$/.test(d) && CARD_START.test(d)) || /^3[47]\d{13}$/.test(d)) && luhn(d);

const isBarcode = (d) => [...d.padStart(13, '0')].reduce((sum, c, i) => sum + Number(c) * (i % 2 === 0 ? 1 : 3), 0) % 10 === 0;
/** The two ways a barcode's digits are printed: 6 917074 111188 and 6 28915 26473 9. No card is printed in either. */
const BARCODE_SHAPES = [[1, 6, 6], [1, 5, 5, 1]];
/**
 * The digits with a printed barcode taken out: a barcode and the weight under it can add up to a card number (D-399).
 * Thirteen digits in one unbroken run stay in: a card read in uneven pieces can look the same, and a card must not pass.
 */
function withoutBarcode(text) {
  const parts = [...text.matchAll(/\d+/g)];
  for (let i = 0; i < parts.length; i += 1) {
    for (const shape of BARCODE_SHAPES) {
      const some = parts.slice(i, i + shape.length);
      if (shape.every((n, k) => some[k]?.[0].length === n) && isBarcode(some.map((p) => p[0]).join(''))) {
        const last = some.at(-1);
        return `${text.slice(0, some[0].index)} ${text.slice(last.index + last[0].length)}`;
      }
    }
  }
  return text;
}

function cardNumber(lines) {
  // A number printed in groups is often read as one line per group.
  let run = [];
  for (const line of [...lines, '']) {
    if (/^[\d\s-]+$/.test(line)) { run.push(line); continue; }
    if (CARD_GROUPS.test(run.join(' '))) return true;
    // Any of those lines in a row may be the card, with a package's own numbers above or below it.
    const groups = withoutBarcode(run.join('\n')).split('\n').map((l) => l.replace(/\D/g, '')).filter(Boolean);
    for (let i = 0; i < groups.length; i += 1) {
      for (let j = i, d = ''; j < groups.length && d.length < 16; j += 1) { d += groups[j]; if (isCardNumber(d)) return true; }
    }
    run = [];
    if (CARD_GROUPS.test(line)) return true;
    for (const m of withoutBarcode(line).matchAll(/(?:\d[ -]?){15,16}/g)) if (isCardNumber(m[0].replace(/\D/g, ''))) return true;
  }
  return false;
}

/** 'bank', 'id', or null when the words are neither. */
export function privateCard(raw) {
  const lines = (raw ?? []).filter((l) => typeof l === 'string').map((l) => l.normalize('NFKC').trim()).filter(Boolean);
  if (lines.length === 0) return null;
  const all = lines.join('\n');
  if (cardNumber(lines)) return 'bank';
  if (lines.some((l) => PASSPORT_CODE.test(l.replace(/\s/g, '')))) return 'id';
  const priced = MONEY.test(all);
  const sold = priced || /gift|cadeau|\bprepaid\b|prépayée/i.test(all);
  if (!sold && THRU.test(all) && (MONTH_YEAR.test(all) || NETWORK.test(all))) return 'bank';
  const packaged = PACKAGE.test(all);
  if (!sold && (packaged ? NETWORK_SURE : NETWORK).test(all) && BANK.test(all)) return 'bank';
  const fields = FIELDS.filter((f) => f.test(all)).length;
  if (CARD_TITLE.test(all) && !priced) return 'id';
  if (packaged) return PERSON.test(all) && (fields >= 2 || MAYBE_TITLE.test(all)) ? 'id' : null;
  if (MAYBE_TITLE.test(all) && fields >= 2) return 'id';
  return fields >= 4 ? 'id' : null;
}
