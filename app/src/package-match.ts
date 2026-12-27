/**
 * Which listings in the prices file are the package Claude just read: same brand, same words, same size and
 * same pack count. Claude's own ranges run under Canadian shelf prices (2026-12-27: Heinz ketchup 750 ml read
 * as $3.49 to $4.99, eight shops at about $6.50), and most of these packages are already priced.
 *
 * Both directions have to agree: a word the package says and the listing does not, or the other way round, is
 * another product, unless it is one of the few words that name no variety. No match is always the safe answer.
 */
import { packsAgree, parseSizeInfo, sizesAgree, words, type SizeInfo } from '../../price/src/hammer-match.ts';

export interface ReadPackage {
  readonly brand: string;
  readonly name: string;
  readonly size: string;
  /** Everything read off the package. */
  readonly lines: readonly string[];
}
export interface Listing {
  readonly name: string;
  readonly brand: string | null;
}
export interface PackageKey {
  readonly brand: readonly string[];
  readonly name: ReadonlySet<string>;
  readonly lines: ReadonlySet<string>;
  readonly size: SizeInfo;
}

/** Words that say nothing about which variety it is. */
const NEUTRAL = new Set(['cereal', 'flavour', 'flavoured', 'flavor', 'flavored', 'drink', 'beverage', 'product', 'original', 'classic', 'regular', 'real', 'squeeze', 'style', 'brand', 'family', 'new', 'canada']);
/** Words that make it another product. A barcode whose listings disagree on one of these is not used. */
const VARIETY = new Set([
  'light', 'lite', 'diet', 'zero', 'sugar', 'organic', 'reduced', 'less', 'low', 'lower', 'lactose', 'fat', 'skim', 'decaf', 'unsalted', 'unsweetened', 'sodium', 'salt', 'salted', 'sweetened',
  'red', 'white', 'dark', 'green', 'black', 'hot', 'spicy', 'mild', 'chili', 'sliced', 'shredded', 'crunchy', 'smooth', 'creamy', 'whole', 'wheat', 'rye', 'multigrain', 'concentrate', 'extra', 'lean',
]);
/** Of those, the ones a package prints only about itself: read on it and not in the listing, it is another product. */
const PRINTED = ['light', 'lite', 'diet', 'zero', 'organic', 'reduced', 'less', 'decaf', 'unsalted', 'unsweetened', 'lactose'];
const PACK_READ = /(?:^|[^\d.,])0*([2-9]|[1-9]\d{1,2})\s*(?:[x×]\s*\d|-?\s*(?:packs?|pk|count|ct|cans|bottles)\b)/i;

const isVariety = (w: string): boolean => VARIETY.has(w) || /^\d+pct$/.test(w);

/** "President's Choice" is printed "PC" as often as not. */
function wordSet(text: string): string[] {
  return [...new Set(words(text.replace(/president['’]?s choice/gi, 'PC')))];
}
/** "11.5 fl oz x 18" said the way the size reader reads it. */
const packFirst = (size: string): string => size.replace(/(\d+(?:[.,]\d+)?\s*(?:fl\.?\s*oz|ml|l|g|kg|oz|lb))\s*[x×*]\s*(\d{1,3})(?!\d)/gi, '$2 x $1');

/** What a listing has to agree with, or null when the package does not say enough. */
export function packageKey(p: ReadPackage): PackageKey | null {
  const brand = wordSet(p.brand);
  const size = parseSizeInfo(packFirst(p.size), packFirst(p.name));
  if (brand.length === 0 || size.sizes.length === 0) return null;
  // The package says it is several and Claude's size does not: one of them would be priced as all of them.
  if (size.packs.length === 0 && p.lines.some((l) => PACK_READ.test(l))) return null;
  return { brand, name: new Set(wordSet(p.name).filter((w) => !brand.includes(w))), lines: new Set(wordSet(p.lines.join(' '))), size };
}

/** One plain word of the brand and one of the name, for finding listings; null when neither is long enough to search by. */
export function searchWords(k: PackageKey): string[] | null {
  const longest = (ws: readonly string[]) => ws.filter((w) => w.length >= 3 && !w.endsWith('pct')).sort((a, b) => b.length - a.length)[0];
  // "berry" is "berries" with its end changed, so the end is left off.
  const out = [longest(k.brand), longest([...k.name].filter((w) => !NEUTRAL.has(w)))].filter((w) => w !== undefined).map((w) => (w.length > 3 && w.endsWith('y') ? w.slice(0, -1) : w));
  return out.length > 0 ? out : null;
}

export function sameProduct(k: PackageKey, l: Listing): boolean {
  const brandWords = wordSet(l.brand ?? '');
  const nameWords = wordSet(l.name);
  const has = new Set([...brandWords, ...nameWords]);
  if (!k.brand.every((w) => has.has(w))) return false;
  // The brand is the maker, not something the product is made with: "Breyers Oreo ice cream" is not an Oreo.
  const maker = brandWords.length > 0
    ? k.brand.every((w) => brandWords.includes(w)) || brandWords.every((w) => k.brand.includes(w))
    : k.brand.every((w) => nameWords.slice(0, k.brand.length + 1).includes(w));
  if (!maker) return false;
  const size = parseSizeInfo('', packFirst(l.name));
  if (!sizesAgree(k.size.sizes, size.sizes) || !packsAgree(k.size.packs, size.packs)) return false;
  for (const w of k.name) if (!has.has(w) && !NEUTRAL.has(w)) return false;
  for (const w of has) {
    if (!k.name.has(w) && !k.brand.includes(w) && !k.lines.has(w) && !NEUTRAL.has(w) && !brandWords.includes(w)) return false;
  }
  return !PRINTED.some((w) => k.lines.has(w) && !has.has(w));
}

/** Whether another listing of the same barcode says it is a variety this one and the package never mention. */
export function saysOtherVariety(k: PackageKey, matched: Listing, other: Listing): boolean {
  const known = new Set([...wordSet(`${matched.brand ?? ''} ${matched.name}`), ...k.name, ...k.brand]);
  return wordSet(`${other.brand ?? ''} ${other.name}`).some((w) => isVariety(w) && !known.has(w));
}
