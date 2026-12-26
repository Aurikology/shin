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
const BANK = word('bank|banque|rbc|td|bmo|cibc|scotiabank|desjardins|tangerine|simplii|wealthsimple|neo|chase|citi|capital one|wells fargo|credit union|caisse');

const CARD_TITLE = word("driver.?s?.? licen[cs]e|permis de conduire|health card|carte santé|carte sante|assurance maladie|social insurance|assurance sociale|social security|permanent resident|résident permanent|carte d.identité|carte étudiante|student card");
const MAYBE_TITLE = word('passport|passeport|identification card|identity card|photo card|carte-photo|citizenship|citoyenneté|nexus|licen[cs]e');
const FIELDS = [
  word('dob|ddn|date of birth|birth date|date de naissance|naissance'), word('sex|sexe'), word('hgt|height|haut|taille'), word('nationality|nationalité'),
  word('surname|given names?|prénoms?'), word('iss|issued|dél|délivré'), word('exp|expiry|expiration'), word('dd\\/ref|dd'),
];
const PASSPORT_CODE = /<{2,}|[A-Z0-9]<[A-Z0-9]{3}[A-Z<]{6}/;

const luhn = (digits) => [...digits].reverse().reduce((sum, d, i) => {
  const n = Number(d) * (i % 2 === 1 ? 2 : 1);
  return sum + (n > 9 ? n - 9 : n);
}, 0) % 10 === 0;
const isCardNumber = (d) => (/^(?:4\d{3}|5[1-5]\d{2}|2[2-7]\d{2}|6\d{3})\d{12}$/.test(d) || /^3[47]\d{13}$/.test(d)) && luhn(d);

function cardNumber(lines) {
  // A number printed in groups is often read as one line per group.
  let run = '';
  for (const line of [...lines, '']) {
    if (/^[\d\s-]+$/.test(line)) { run += `${line} `; continue; }
    const digits = run.replace(/\D/g, '');
    if (CARD_GROUPS.test(run) || isCardNumber(digits)) return true;
    run = '';
    if (CARD_GROUPS.test(line)) return true;
    for (const m of line.matchAll(/(?:\d[ -]?){15,16}/g)) if (isCardNumber(m[0].replace(/\D/g, ''))) return true;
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
  if (!sold && NETWORK.test(all) && BANK.test(all)) return 'bank';
  const fields = FIELDS.filter((f) => f.test(all)).length;
  if (CARD_TITLE.test(all) && !priced) return 'id';
  if (MAYBE_TITLE.test(all) && fields >= 2) return 'id';
  return fields >= 4 ? 'id' : null;
}
