/**
 * The price on a shelf tag, from the words the phone read and how big each was printed. Read on the phone, so it costs
 * nothing and nothing leaves it (docs/decisions.md, "The thing says what it is, the tag says what it costs").
 *
 * A tag prints the price a shopper pays bigger than anything else on it. The other numbers with cents are the price by
 * weight, the old price and what is saved, and each says so beside it. A price that is not clearly the biggest is not
 * offered: a wrong price turns a bad deal into "Great price!", and typing three digits is the way it always worked.
 */
// No lookbehind: iOS 16.0 to 16.3 cannot parse one, and the whole app would not start (D-372).
const WEIGHT = /(?:\/|\bper\b|\ble\b|\bpar\b|\bau\b|\d)\s?(?:\d{1,4}\s?)?(?:g|gr|kg|kgs?|kal|kilo\w*|lbs?|ml|l|lit\w*|oz|ounce|once)\b|unit\s?price|prix\s?unitaire|per\s?(?:ounce|oz|100|kilo|kg|lb|unit|sheet|load)|^\W*\/?\s?(?:kg|lbs?|100\s?g)\W*$/i;
const LB = /(?:\/|\bper\s|\bla\s)\s?(?:[l1i]bs?|livre)\b/i;
/** A line, or the bit beside a price, that says only "per pound". The l is often read as a 1. */
const LB_ALONE = /^\W*(?:(?:per|la)\s)?(?:[l1i]bs?|livre)\W*$/i;
const KG = /(?:\/|\bper\s|\ble\s)\s?(?:kg|kilo\w*)\b/i;
const LB_PER_KG = 2.2046;
const NOT_NOW = /\b(?:was|reg(?:ular)?|save[sd]?|saving|off|avant|r[ée]g(?:ulier)?|[ée]conomi\w*|[ée]pargne\w*|rabais|before|compare|msrp|pdsf|deposit|consigne|dep[oô]t|total|sub-?total|tax|taxes|change|visa|points?|pts)\b/i;
const WHOLE = /(?:^|[^\d.,/-])(\d{1,3})\s?[.,]\s?(\d{2})(?!\d)(?!\s?%)(?!\s?[.,/]\s?\d)/g;
/** "1 299,99": the part after the space is not a price of its own. */
const THOUSANDS = /\d[\s\u00a0\u202f]$/;
/** "2 for 5", "3/$5" and "3/5.00". "10/25" may be a date and "6/33 cL" a pack, so a slash needs a dollar sign or cents. */
const MULTI = /(?:^|[^\d.,/])([2-9]|1[0-2])\s?(?:(?:for|pour)\s?\$?\s?|\/\s?(?=\$|\d{1,2}[.,]\d{2}|\d{1,2}\s?\$)\$?\s?)(\d{1,2})(?:[.,](\d{2}))?(?!\d)(?!\s?(?:\/|%|"|(?:cl|ml|l|g|kg|oz|lb|mm|cm)\b))/i;
/** The same with its price on another line. */
const MULTI_ALONE = /^\W*([2-9]|1[0-2])\s?(?:for|pour|\/)\W*$/i;
/** A line that says only what the price above or below it is per. */
const PER_ALONE = /^\W*(?:(?:per|par|le|la|au|the|each)\b\W*)?(?:100\s?(?:g|gr|ml)|kg|kilo\w*|lbs?|livre|oz|ounce|once)\W*$/i;
/** A line that says only that the price above or below it is a saving, an old price or a total. */
const NOT_NOW_ALONE = /^\W*(?:you\s|vous\s|best\s|meilleur\s)?(?:was|reg(?:ular)?|save|saving|avant|r[ée]g(?:ulier)?|[ée]conomi\w*|[ée]pargne\w*|rabais|before|compare|msrp|pdsf|deposit|consigne|dep[oô]t|total|sub-?total|tax|taxes|points?|pts)(?:\s(?:price|prix|at|up to))?\W*$/i;
/** Words that make the price ask for more than the one thing: buy several, a coupon, "from", by the month (D-404). */
const STRINGS = /\bmust\s?buy\b|\b(?:when|if)\s+you\s+buy\b|\bbuy\s+\d|\bachetez\s+\d|l.?\s?achat\s+de\s+\d|\bcoupons?\b|\brebate\b|\bstarting\s+(?:at|from)\b|[àa]\s+partir\s+de|\b(?:from|d[èe]s)\s+\$?\d|(?:\/|\bper\s|\ba\s|\bpar\s)\s?(?:month|mois|mo\b)/i;
/** A price only members pay. The phone cannot tell who has the card, and stores print either price bigger (D-410). */
const MEMBERS = /\bmembers?\b(?!['\u2019]s\s?mark)|\bmembres?\b|with\s?(?:your\s|the\s|\w{2,6}\s)?card\b|\bavec\s+(?:la\s+|votre\s+)?carte\b|\bclub\s+price\b|\bprix\s+club\b/i;
/** A price this much taller than the next one is the price. */
const CLEARLY = 1.25;
/** A price much smaller than the biggest is on a tag further away. */
const FAR = 0.4;
/** More prices than this is a receipt, a flyer or a shelf of tags, and none of them is "the" price. */
const MOST_PRICES = 6;

/** ML Kit's result as flat lines with a height, a middle and a left edge, all in the picture's own pixels. */
export function sizedLines(result) {
  return (result?.blocks ?? []).flatMap((b) => b?.lines ?? []).map((l) => {
    const b = l?.boundingBox;
    const ok = b && [b.left, b.top, b.right, b.bottom].every(Number.isFinite);
    return ok && typeof l.text === 'string' ? { text: l.text.trim(), h: b.bottom - b.top, y: (b.top + b.bottom) / 2, x: b.left, r: b.right } : null;
  }).filter((l) => l && l.text !== '' && l.h > 0);
}

/**
 * Every price the lines hold, tallest first. `old` says it is a saving, an old price or a total; `lb` that it is per pound;
 * `aside` that it is not what a pack costs (any of those, or by another weight).
 */
export function pricesOn(lines) {
  const found = [];
  const beside = (l, re) => lines.some((k) => k !== l && re.test(k.text) && !/\d[.,]\d{2}/.test(k.text) && k.h <= l.h * 1.2
    && Math.abs(k.y - l.y) < l.h * 0.8 && ((k.x >= l.r - l.h * 0.5 && k.x - l.r < l.h * 1.5) || (l.x >= k.r - l.h * 0.5 && l.x - k.r < l.h * 1.5)));
  /** The line right over or right under this one, when it says nothing but what `re` looks for and has no price of its own beside it. */
  const stacked = (l, re) => lines.find((k) => k !== l && re.test(k.text) && k.x < l.r && l.x < k.r && Math.abs(k.y - l.y) - (k.h + l.h) / 2 < Math.max(k.h, l.h * 0.4)
    && !lines.some((o) => o !== l && o !== k && /\d[.,]\d{2}/.test(o.text) && Math.abs(o.y - k.y) < k.h));
  for (const l of lines) {
    const add = (cents, h = l.h, sure = true) => {
      if (cents < 10 || cents > 99999) return;
      const old = NOT_NOW.test(l.text) || beside(l, NOT_NOW) || Boolean(stacked(l, NOT_NOW_ALONE));
      const lb = LB.test(l.text) || beside(l, LB_ALONE) || Boolean(stacked(l, LB_ALONE));
      found.push({ cents, h, sure, line: l, old, lb, aside: old || lb || WEIGHT.test(l.text) || beside(l, WEIGHT) || Boolean(stacked(l, PER_ALONE)) });
    };
    const over = lines.find((k) => k !== l && k.y < l.y + l.h * 0.4 && MULTI_ALONE.test(k.text)) && (stacked(l, MULTI_ALONE) ?? lines.find((k) => k !== l && MULTI_ALONE.test(k.text) && Math.abs(k.y - l.y) < l.h * 0.8 && k.r <= l.x + l.h * 0.5 && l.x - k.r < l.h * 1.5));
    const each = over ? Number(MULTI_ALONE.exec(over.text)[1]) : 1;
    const multi = MULTI.exec(l.text);
    if (multi) { add(Math.round((Number(multi[2]) * 100 + Number(multi[3] ?? 0)) / Number(multi[1]))); continue; }
    const whole = [...l.text.matchAll(WHOLE)];
    for (const m of whole) if (m[1].length < 3 || !THOUSANDS.test(l.text.slice(0, l.text.indexOf(m[1], m.index)))) add(Math.round((Number(m[1]) * 100 + Number(m[2])) / each));
    if (whole.length > 0) continue;
    const cent = /^\W{0,2}(\d{2})\s?[¢c]\W?$/.exec(l.text);
    if (cent) { add(Number(cent[1])); continue; }
    // Big digits with small raised cents: "3" and "99" are two lines, or run together as "399".
    const dollars = /^\$?\s?(\d{1,3})\s?[.,]?$/.exec(l.text);
    const cents = dollars && lines.find((k) => k !== l && /^[.,]?\s?\d{2}\s?(?:[¢$]|ea\.?|ch\.?)?$/i.test(k.text) && k.h < l.h * 0.85
      && k.x >= l.r - l.h * 0.5 && k.x - l.r < l.h * 0.8 && Math.abs(k.y - l.y) < l.h * 0.7);
    if (cents) { add(Number(dollars[1]) * 100 + Number(cents.text.replace(/\D/g, ''))); continue; }
    // Without a dollar sign only an ending no weight or calorie count has: 399 is a price, 200 and 425 may be anything.
    const run = l.text.includes('$') ? /^\$?\s?(\d{1,2})\s?(\d[05789])\s?\$?$/.exec(l.text) : /^(\d{1,2})\s?([4-9]9|9[78])$/.exec(l.text);
    if (run) add(Number(run[1]) * 100 + Number(run[2]), l.h, l.text.includes('$'));
  }
  // A tag with a price per kilo that is 2.2046 times another price has said that one is per pound, whether "/lb" was read or not.
  for (const k of found) {
    if (!KG.test(k.line.text)) continue;
    for (const p of found) if (p.line !== k.line && p.h > k.h && Math.abs(p.cents * LB_PER_KG - k.cents) <= 2) { p.lb = true; p.aside = true; }
  }
  return found.sort((a, b) => b.h - a.h);
}

/**
 * The price to pay in cents, or null when the words do not make one clear. `perLb`: the thing is sold by the pound, so
 * only a price per pound is offered; otherwise a price per pound never is.
 */
export function tagPrice(lines, { perLb = false } = {}) {
  if (lines.some((l) => STRINGS.test(l.text) || MEMBERS.test(l.text))) return null;
  const every = pricesOn(lines);
  const all = every.filter((p) => p.h >= every[0].h * FAR);
  if (new Set(all.map((p) => p.cents)).size > MOST_PRICES) return null;
  if (perLb) {
    const [top, ...rest] = all.filter((p) => !p.old);
    return top?.lb && !rest.some((p) => p.cents !== top.cents && top.h < p.h * CLEARLY) && !all.some((p) => p.old && p.h > top.h * 1.05) ? top.cents : null;
  }
  const pay = all.filter((p) => !p.aside);
  const [top] = pay;
  if (!top) return null;
  // "399" with no point and no dollar sign is a price only when nothing else on the tag comes near its size.
  if (!top.sure && lines.some((l) => l.h < top.h * 0.99 ? l.h * CLEARLY > top.h : l !== top.line)) return null;
  const next = pay.find((p) => p.cents !== top.cents);
  if (next && top.h < next.h * CLEARLY) return null;
  // A price printed smaller than an old price or a price by weight is not the one a tag is about.
  if (all.some((p) => p.aside && p.cents !== top.cents && p.h > top.h * 1.05)) return null;
  return top.cents;
}

/** How long a pad looks for a tag before it lets the phone rest. */
export const TAG_WATCH_MS = 30000;
/** Two looks this far apart have to agree. */
export const TAG_LOOK_MS = 500;

/**
 * Looks for a tag until two looks in a row read the same price, then says it once. `reader` is the phone's own
 * (pack-name.js) and null in a browser, where there is nothing to look with. `onEnd`: the time ran out. Returns the way to stop it.
 */
export function watchTag({ reader, onPrice, perLb = () => false, onEnd = () => {}, maxMs = TAG_WATCH_MS, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id) }) {
  if (!reader) return null;
  let before = null;
  let over = false;
  const stop = () => {
    if (over) return;
    over = true;
    clearTimer(timer);
    reader.stop();
  };
  const timer = setTimer(() => { stop(); onEnd(); }, maxMs);
  reader.start((_lines, result) => {
    if (over) return;
    const cents = tagPrice(sizedLines(result), { perLb: perLb() });
    if (cents !== null && cents === before) { stop(); onPrice(cents); return; }
    before = cents;
  });
  return stop;
}
