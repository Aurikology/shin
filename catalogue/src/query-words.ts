/**
 * What a shopper's typed words mean, before they become a full-text query (D-269, bug sweep 2026-11-11 family 4,
 * rerun 2026-11-27: 25 of 191 queries still failed on the live catalogue).
 *
 * Three things the index cannot do on its own, because FTS5 with `unicode61` matches exact tokens only:
 *
 * 1. SHORTHAND. "oj", "pb" and "tp" are how people write orange juice, peanut butter and toilet paper on a list;
 *    the index has no synonym table, so "oj" answered a Korean soybean paste named "OJ CHEONGGUKJANG". A lone
 *    fat percentage ("2%", "1%") is milk on a Canadian list, and found nothing at all because the query tokenizer
 *    drops one-character tokens. These are rewritten as text (`shorthand`), so everything downstream (the exact
 *    name lift, the spelling retry, the vector arm) sees the words that were meant.
 *
 * 2. ALTERNATIVES. Some words are right as typed AND right in another spelling, and only the row can say which:
 *    "pc" is a brand token on some rows ("PC" Gouda) and "President's Choice" on most (no row is tokenised "pc"
 *    AND "ketchup", eight are "president choice ketchup"). An apostrophe splits a possessive into two tokens in
 *    the index ("Kellogg's" -> kellogg, s), so "kelloggs" and "natures" matched nothing of Kellogg's or Nature's
 *    Path; a plural cannot reach a singular row either ("eggs" never finds "Egg"). Each such word becomes a group,
 *    the typed form OR the other one (`ftsTerms`).
 *
 * 3. LETTER PAIRS. "m&m's" and "m & m" are one-letter tokens, all dropped, so the query was empty. The letters
 *    are kept as a phrase ("m m s"), which is how the index holds "M&M's".
 */

/** One query term: the alternatives that satisfy it, each a word or a phrase ("m m s", "president choice"). */
export type Term = { readonly alts: readonly string[]; readonly typed: string };

/** Whole-word shorthand, rewritten as text. Lower case keys, matched as whole words. */
const SHORTHAND: Readonly<Record<string, string>> = {
  oj: 'orange juice',
  pb: 'peanut butter',
  tp: 'toilet paper',
  mms: "m&m's",
  'm&ms': "m&m's",
};

/**
 * Whole-word alternatives: the typed word stays, and the other spelling also satisfies the term. Written as FTS5
 * expressions: NEAR, because the index holds "President's Choice" as president, s, choice, so a plain phrase
 * "president choice" would miss every row spelled with the apostrophe.
 */
const ALTERNATIVES: Readonly<Record<string, readonly string[]>> = {
  pc: ['NEAR("president" "choice", 1)'],
};

/** A lone fat percentage: "2%", "1 %", "3.25%", "0%". */
const LONE_PERCENT = /^\s*(\d{1,2}(?:\.\d{1,2})?)\s*%\s*$/u;

/** A typed word's own entry: "constructor" is on every object, and a toy named one ended the search (D-371). */
const entry = <T>(table: Readonly<Record<string, T>>, word: string): T | undefined => (Object.hasOwn(table, word) ? table[word] : undefined);

/** The typed text with shorthand spelled out, or the text unchanged. */
export function shorthand(text: string): string {
  const lone = LONE_PERCENT.exec(text);
  if (lone) return `${lone[1]}% milk`;
  // Space-separated words only: "tp-link", "pb&j" and "pb2" are names, not shorthand.
  return text.replace(/(?<!\S)[^\s]+(?!\S)/gu, (w) => entry(SHORTHAND, w.toLowerCase()) ?? w);
}

/**
 * The singular a trailing "s" may stand for, or null. Only words of four letters or more, and not "ss", "us" or
 * "is" endings (glass, swiss, hummus, asparagus, kiwis is fine). Also used for the exact-name comparison, so
 * "apple" is named exactly by a row called "Apples".
 */
export function singularOf(word: string): string | null {
  if (word.length < 4 || !word.endsWith('s')) return null;
  if (/(ss|us|is)$/.test(word)) return null;
  return word.slice(0, -1);
}

/**
 * A name as a list of singular words, for comparing what was typed with what a row is called. The lone "s" an
 * apostrophe leaves behind ("kellogg s") is dropped, so "kelloggs" and "Kellogg's" compare equal.
 */
export function singularName(normalized: string): string {
  return normalized
    .split(' ')
    .filter((w) => w !== 's')
    .map((w) => singularOf(w) ?? w)
    .join(' ');
}

const LETTER_PAIR = /(?<![\p{L}\p{N}])(\p{L})\s*&\s*(\p{L})('?s)?(?![\p{L}\p{N}])/gu;

/**
 * The full-text terms of a query. Same split as before (letters, digits and "." inside a word; one-character
 * tokens dropped) with three additions: a digit typed before "%" is kept ("2% milk" needs the "2"), letter pairs
 * joined by "&" become one phrase, and the alternatives above.
 */
export function ftsTerms(text: string): Term[] {
  const lower = text.toLowerCase().replace(/["*()]/g, ' ');
  const pairs: Term[] = [];
  const rest = lower.replace(LETTER_PAIR, (_m, a: string, b: string, s: string | undefined) => {
    const phrase = `${a} ${b}${s ? ' s' : ''}`;
    pairs.push({ alts: [phrase], typed: phrase });
    return ' ';
  });
  const keepDigits = new Set([...rest.matchAll(/(\d+(?:\.\d+)?)\s*%/gu)].map((m) => m[1]!));
  const words = rest.split(/[^\p{L}\p{N}.]+/u).filter((t) => t.length > 1 || keepDigits.has(t));
  /*
   * The singular is offered only for a word that is not the last one. The last word already completes as a
   * prefix, and widening it was measured to hurt: on the 2026-11-27 battery a lone "apples" with "apple" as an
   * alternative pulled every apple-flavoured row into the first 60 and answered "Apple Snack"; "eggs", "chips",
   * "noodles", "compliments" and "œufs" all moved to worse rows. The possessives this is for ("kelloggs corn
   * flakes", "natures path") sit before the last word.
   */
  const terms: Term[] = words.map((w, i) => {
    const other = entry(ALTERNATIVES, w) ?? (i < words.length - 1 && singularOf(w) ? [singularOf(w)!] : []);
    return { alts: [w, ...other], typed: w };
  });
  return [...pairs, ...terms];
}

/** The typed words alone, as the old tokenizer gave them (the spelling step and the length checks read these). */
export function typedTokens(terms: readonly Term[]): string[] {
  return terms.map((t) => t.typed);
}

/**
 * The FTS5 MATCH string. The last typed word keeps its prefix wildcard (a half-typed word completes); its
 * alternatives are exact. Measured 2026-11-27 and rejected: taking a known last word whole instead of as a
 * prefix fixed "water 500ml" but moved "sugar 1 kg" to brownie bites and "apple" back to a Larabar; the size
 * case is fixed where it lives instead, by the sized pass in `search.ts`.
 */
export function joinTerms(terms: readonly Term[], op: 'AND' | 'OR', shortToken: number): string {
  return terms
    .map((t, i) => {
      const last = i === terms.length - 1 && !t.typed.includes(' ');
      const rendered = t.alts.map((a, j) =>
        a.startsWith('NEAR(') ? a : last && j === 0 && a.length >= shortToken ? `"${a}"*` : `"${a}"`,
      );
      return rendered.length === 1 ? rendered[0] : `(${rendered.join(' OR ')})`;
    })
    .join(` ${op} `);
}
