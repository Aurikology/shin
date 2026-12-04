/**
 * ONE place every setting the code reads lives.
 *
 * WHY. Founder, 2026-09-27: "some code is dependent on certain decisions. When
 * a decision is changed, their code is normally not changed, this creates a
 * lot of piled up garbage in the repo." Before this file, the same env var
 * was read from a dozen different spots with a dozen slightly different
 * defaults, and nothing tied a read to the ruling that decided its value.
 * Retiring a ruling should turn the build red until the code that reads its
 * key is gone too; that only works if every read goes through one table.
 *
 * WHAT A KEY IS. Each row below is one environment variable this repo's live
 * code reads, tagged with the exact RULINGS.md `### ` title that decided its
 * value, or the literal string `'operational'` when no ruling decided it (a
 * port, a path, a token, a log file -- plumbing, not a product decision).
 * `scripts/test/settings-rulings.test.mjs` fails the build when a ruling
 * title here is not a real heading in RULINGS.md, or when a `SHIN_*` name on
 * a RULINGS.md `Governs:` line has no row here.
 *
 * HOW A GETTER WORKS. Every getter takes the SAME optional `env` parameter
 * the call sites already used before this module existed
 * (`env: NodeJS.ProcessEnv = process.env`), and returns the RAW value --
 * `undefined` when unset, otherwise exactly what `process.env` held, with no
 * trim and no default applied here. Every trim, default, boolean check or
 * numeric parse that used to sit next to `process.env.X` still sits next to
 * the call to this module's getter, unchanged. That is deliberate: it is what
 * keeps a read-once module-level constant reading once, a read-per-call
 * default parameter reading per call, and a `.trim() || 'off'` check reading
 * exactly the same values it read before -- for every configuration this
 * repo's tests already cover. Moving the literal `process.env.X` into one
 * function per key is the whole change; the parsing around it is not
 * rewritten, because rewriting it is exactly the kind of edit this module
 * exists to make unnecessary next time a ruling changes.
 *
 * SECRETS (`secret: true` below: API keys, tokens) are read through the same
 * getters, but no getter here gives one a default value, and nothing in this
 * module ever logs one. `ANTHROPIC_API_KEY` and the rest
 * stay absent-or-present; a caller's own `?? ''` still decides what "absent"
 * means to it, exactly as before.
 *
 * `.env` (repo root, gitignored) is loaded into `process.env` by
 * `identify/src/env.ts`'s `loadDotEnv()`, called once from
 * `identify/src/cap.ts` before the first spend-cap check of a process; that
 * call site is unchanged by this module. A getter below reads whatever
 * `process.env` holds at the time it is called, `.env`-sourced or not.
 */

export interface SettingKey {
  /** The environment variable name, exactly as `process.env` would key it. */
  readonly env: string;
  /** Prose describing the default a caller applies when this is unset (this module applies none). */
  readonly default: string;
  /** The exact RULINGS.md `### ` title that decided this value, or 'operational'. */
  readonly ruling: string;
  /** True for an API key or token: never given a default, never logged, here or anywhere else. */
  readonly secret?: true;
}

/** Every setting this repo's live code reads. One row per environment variable, not per call site. */
export const SETTINGS: readonly SettingKey[] = [
  // -- Settings whose only reader went with the Gemini scan (RULINGS.md, 'Pexi uses Gemini for nothing'); their rulings are the founder's to retire --
  { env: 'SHIN_BARCODE_OWN_PRICES', default: "'1' (on)", ruling: "A scanned barcode answers with Shin's own prices too" },
  { env: 'SHIN_REPEAT_CACHE', default: "'data/repeat-cache.db'", ruling: 'Caching and cancellation' },
  // -- Model spend cap: the dollar spend cap -----------------------
  { env: 'SHIN_PHOTO_DAILY_CAP_CAD', default: '10 (CAD, soft cap)', ruling: 'Model spend cap' },
  { env: 'SHIN_PHOTO_HARD_CAP_CAD', default: '10x the soft cap', ruling: 'Model spend cap' },
  { env: 'SHIN_SPEND_CAP_STORE_PATH', default: 'identify/data/spend-cap.json', ruling: 'Model spend cap' },
  // -- Shin Plus pricing and free scans ------------------------------------
  { env: 'SHIN_FREE_SCANS_PER_WEEK', default: 'unset/empty/0/NaN -> unlimited (off)', ruling: 'Shin Plus pricing and free scans' },
  // -- Record everything the user does -------------------------------------
  { env: 'SHIN_ACCESS_LOG', default: '<SHIN_DATA_DIR>/access.log', ruling: 'Record everything the user does' },
  { env: 'SHIN_SHUTTER_LOG', default: "off; 'on' enables", ruling: 'Record everything the user does' },
  { env: 'SHIN_SHUTTER_DIR', default: '<SHIN_DATA_DIR>/shutter', ruling: 'Record everything the user does' },
  // -- Server-side guards and limits ----------------------------------------
  { env: 'SHIN_RATE_CODE_PER_10MIN', default: '200', ruling: 'Server-side guards and limits' },
  { env: 'SHIN_RATE_CODE_PER_DAY', default: '1500', ruling: 'Server-side guards and limits' },
  { env: 'SHIN_RATE_IP_PER_10MIN', default: '90', ruling: 'Server-side guards and limits' },
  { env: 'SHIN_RATE_IP_PER_DAY', default: '600', ruling: 'Server-side guards and limits' },
  { env: 'SHIN_CAP_CLAUDE_DEVICE_PER_DAY', default: '40 (Claude-backed answers per phone per day; the 429 says when it frees)', ruling: 'Server-side guards and limits' },
  { env: 'SHIN_CAP_CLAUDE_IP_PER_DAY', default: '100 (Claude-backed answers per address per day; an IPv6 address counted as its /64)', ruling: 'Server-side guards and limits' },
  { env: 'SHIN_CAP_PRICE_DEVICE_PER_DAY', default: '60 (typed prices and corrections one phone may send in a day)', ruling: 'Server-side guards and limits' },
  { env: 'SHIN_CAP_PRICE_IP_PER_DAY', default: '300 (typed prices and corrections one address may send in a day)', ruling: 'Server-side guards and limits' },
  // -- Catalogue first; Claude, with no web search, is the capped price-range fallback -----
  { env: 'SHIN_CATALOGUE_FIRST', default: "on since 2026-09-28; only '0', 'off' or 'false' turns it off", ruling: 'Catalogue first; Claude, with no web search, is the capped price-range fallback' },
  { env: 'SHIN_RANGE_ASK_MONTHLY_CAP', default: '10000 (asks per UTC month, raised from 1000 on 2026-11-21 with the move to Claude Haiku 5.5; no day may use more than twice its even share of what is left, at least 50; 0 turns the ask off)', ruling: 'Catalogue first; Claude, with no web search, is the capped price-range fallback' },
  { env: 'SHIN_RANGE_ASK_CEILING_CENTS', default: '2000000 (highest high_cents accepted)', ruling: 'Catalogue first; Claude, with no web search, is the capped price-range fallback' },
  { env: 'SHIN_RANGE_ASK_STORE_PATH', default: 'identify/data/range-ask.json', ruling: 'Catalogue first; Claude, with no web search, is the capped price-range fallback' },
  // -- A scan never ends with no result ------------------------------------
  { env: 'SHIN_PACK_READ_MONTHLY_CAP', default: '300 (frames Claude reads per UTC month; 0 turns the read off)', ruling: 'A scan never ends with no result' },
  { env: 'SHIN_PACK_READ_STORE_PATH', default: 'identify/data/pack-read.json', ruling: 'A scan never ends with no result' },
  { env: 'SHIN_DEVELOPER_DEVICES', default: 'unset -> no device is a developer; only the admin token may ask for the pack read', ruling: 'A scan never ends with no result' },

  // -- Operational: plumbing with no product ruling ------------------------
  { env: 'PORT', default: '4173', ruling: 'operational' },
  { env: 'SHIN_BIND_HOST', default: "unset -> loopback only (127.0.0.1 and ::1); '0.0.0.0' or '::' opens the LAN on purpose", ruling: 'operational' },
  { env: 'SHIN_CATALOGUE', default: 'data/catalogue.db (repo-relative)', ruling: 'operational' },
  { env: 'SHIN_US_NAMES_INDEX', default: 'catalogue/data/us-names.db (repo-relative; built by catalogue/src/fetch_us_names.py; missing file = skipped, logged once)', ruling: 'A scan never ends with no result' },
  { env: 'SHIN_VECTORS', default: 'unset -> decided from embedded row count', ruling: 'operational' },
  { env: 'SHIN_USER_CATALOGUE', default: 'derived from SHIN_SCANS, or data/user-catalogue.db', ruling: 'operational' },
  { env: 'SHIN_SCANS', default: 'data/scans.db', ruling: 'operational' },
  { env: 'SHIN_PRICES', default: 'price/data/prices.db', ruling: 'operational' },
  { env: 'SHIN_GAPS', default: 'data/gaps.db', ruling: 'operational' },
  { env: 'SHIN_EXCLUDED_SOURCES', default: "unset -> no source excluded; comma-separated switch names (kroger, hammer, openfoodfacts, icecat, ...; table in catalogue/src/source-rights.ts) remove that source's price and catalogue rows from every shopper answer, read once at start", ruling: 'operational' },
  { env: 'SHIN_ICECAT_NO_AI', default: "unset -> off; '1' keeps Icecat rows out of the placement run's embeddings, word-search neighbours and Claude chooser (Open Icecat licence clause 10); the earlier vector and Claude-range guards are always on", ruling: 'operational' },
  { env: 'SHIN_OVERPASS', default: 'https://overpass-api.de/api/interpreter', ruling: 'operational' },
  { env: 'SHIN_CORRECTIONS', default: 'price/data/corrections.db', ruling: 'operational' },
  { env: 'SHIN_PYTHON', default: "'python' on Windows, 'python3' elsewhere (printout intake's PDF reader)", ruling: 'operational' },
  { env: 'REVENUECAT_SECRET_KEY', default: 'unset -> nobody is Plus', ruling: 'operational', secret: true },
  { env: 'SHIN_PLUS_TRUST_CLIENT', default: "unset; '1' believes x-shin-plus when no RevenueCat key is set", ruling: 'operational' },
  { env: 'SHIN_RATE_DOOR_IP_PER_10MIN', default: '6000 (the address ceiling, an IPv6 address counted as its /64; each phone has its own 1200)', ruling: 'Server-side guards and limits' },
  { env: 'SHIN_RATE_DOOR_IP_PER_DAY', default: '75000 (the address ceiling; each phone has its own 15000)', ruling: 'Server-side guards and limits' },
  { env: 'SHIN_FREE_SCANS_PER_IP_DAY', default: '2000 (raised from 150 on 2026-11-21; an IPv6 address counted as its /64; phones new today also share a fixed 300 and get 3 free scans on an address where 3 phones used up their week today), only while the free scan limit is on', ruling: 'Server-side guards and limits' },
  { env: 'SHIN_SHOPPER_VOICE', default: "unset -> on; 'off' stops typed prices and learned picks from changing any shown answer (they are still stored)", ruling: 'operational' },
  { env: 'SHIN_BRIDGE', default: "unset -> the live server; '1' only in pexi-bridge.service: the warm copy a deploy runs while the live server restarts (app/src/handoff.ts, D-313)", ruling: 'operational' },
  { env: 'SHIN_REUSE_PORT', default: "unset -> the port belongs to this process alone; '1' only in the pexi-server and pexi-bridge unit files, never pexi.env: the two share the port during a deploy (Linux only)", ruling: 'operational' },
  { env: 'SHIN_WARM_CACHES', default: "unset -> on; 'off' leaves the price caches and the typed-name index to the first request that needs them (app/src/warm-caches.ts)", ruling: 'operational' },
  { env: 'SHIN_NETWORK_SALT', default: 'unset -> a random salt made once and kept in <SHIN_DATA_DIR>/network-salt', ruling: 'operational', secret: true },
  { env: 'SHIN_BACKUP_DIR', default: 'unset -> the newest backup is not looked for and health says the backup age is not checked', ruling: 'operational' },
  { env: 'SHIN_HEALTH_DIR', default: 'unset -> <SHIN_DATA_DIR>/health, where the Mac jobs write <job>.json and <job>.FAILED', ruling: 'operational' },
  { env: 'SHIN_WATCH_MIN_FREE_GB', default: '10 (health reports a problem under this much free disk)', ruling: 'operational' },
  { env: 'SHIN_WATCH_OPENPRICES_DAYS', default: '60 (health reports a problem when Open Prices was last loaded longer ago; 0 turns the check off)', ruling: 'operational' },
  { env: 'SHIN_ADMIN_TOKEN', default: 'unset -> every /api/admin/* path answers 404', ruling: 'operational', secret: true },
  { env: 'SHIN_DATA_DIR', default: 'process.cwd()/data', ruling: 'operational' },
  { env: 'SHIN_PHOTOS', default: '<repo>/app/data/photos/', ruling: 'operational' },
  { env: 'SHIN_PHOTO_RETENTION_DAYS', default: 'null (keep forever)', ruling: 'operational' },
  { env: 'SHIN_PEOPLE_DB', default: '<dataDir>/people.db', ruling: 'operational' },
  { env: 'SHIN_INVITE_CODE', default: 'unset/empty -> no invite code required', ruling: 'operational' },
  { env: 'SHIN_INVITES', default: 'empty string -> no named invites tracked', ruling: 'operational' },
  { env: 'SHIN_REQUIRE_DB', default: 'unset -> no database required at boot', ruling: 'operational' },
  { env: 'VOYAGE_API_KEY', default: 'unset -> falls back to the local embedder', ruling: 'operational', secret: true },
  { env: 'BESTBUY_API_KEY', default: 'unset -> Best Buy source unavailable', ruling: 'operational', secret: true },
  { env: 'BESTBUY_API_BASE', default: "the source's own DEFAULT_BASE", ruling: 'operational' },
  { env: 'EBAY_API_BASE', default: 'production base, or sandbox if EBAY_ENV=sandbox', ruling: 'operational' },
  { env: 'EBAY_ENV', default: "unset -> production base (not 'sandbox')", ruling: 'operational' },
  { env: 'EBAY_CLIENT_ID', default: 'falls back to EBAY_APP_ID', ruling: 'operational', secret: true },
  { env: 'EBAY_APP_ID', default: 'unset -> eBay source unavailable', ruling: 'operational', secret: true },
  { env: 'EBAY_CLIENT_SECRET', default: 'falls back to EBAY_CERT_ID', ruling: 'operational', secret: true },
  { env: 'EBAY_CERT_ID', default: 'unset -> eBay source unavailable', ruling: 'operational', secret: true },
  { env: 'SOLDCOMPS_API_KEY', default: 'unset -> soldcomps source unavailable', ruling: 'operational', secret: true },
  { env: 'SOLDCOMPS_API_BASE', default: "the source's own DEFAULT_BASE", ruling: 'operational' },
  // -- The remote status the app reads at start-up (app/src/app-status.ts): a minimum build and a switch-off list --
  { env: 'SHIN_APP_MIN_VERSION', default: "unset or malformed -> no minimum (every build is supported); format 'YYYY-MM-DD.N', the app's APP_VERSION", ruling: 'operational' },
  { env: 'SHIN_APP_FEATURES_OFF', default: 'unset -> nothing switched off; a comma list of feature names the app knows (watchlist, share, pastscans, removed, correct, savings, pack, centsfirstpad)', ruling: 'operational' },
];

/**
 * The raw value of one setting: exactly what `env[name]` holds, `undefined`
 * when unset. Every getter below is this, named after its env var, so a
 * caller keeps writing its own `?.trim()`, `?? fallback` or boolean check
 * right where it always did.
 */
function raw(env: NodeJS.ProcessEnv, name: string): string | undefined {
  return env[name];
}

/* eslint-disable @typescript-eslint/naming-convention -- named after the env var on purpose: grep for the var, find the getter, no second name to keep in sync. */

export function SHIN_PHOTO_DAILY_CAP_CAD(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_PHOTO_DAILY_CAP_CAD');
}
export function SHIN_PHOTO_HARD_CAP_CAD(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_PHOTO_HARD_CAP_CAD');
}
export function SHIN_SPEND_CAP_STORE_PATH(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_SPEND_CAP_STORE_PATH');
}
export function SHIN_FREE_SCANS_PER_WEEK(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_FREE_SCANS_PER_WEEK');
}
export function SHIN_PLUS_SCANS_PER_WEEK(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_PLUS_SCANS_PER_WEEK');
}
export function SHIN_ACCESS_LOG(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_ACCESS_LOG');
}
export function SHIN_SHUTTER_LOG(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_SHUTTER_LOG');
}
export function SHIN_SHUTTER_DIR(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_SHUTTER_DIR');
}
export function SHIN_RATE_CODE_PER_10MIN(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_RATE_CODE_PER_10MIN');
}
export function SHIN_RATE_CODE_PER_DAY(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_RATE_CODE_PER_DAY');
}
export function SHIN_RATE_IP_PER_10MIN(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_RATE_IP_PER_10MIN');
}
export function SHIN_RATE_IP_PER_DAY(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_RATE_IP_PER_DAY');
}
export function SHIN_CAP_CLAUDE_DEVICE_PER_DAY(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_CAP_CLAUDE_DEVICE_PER_DAY');
}
export function SHIN_CAP_CLAUDE_IP_PER_DAY(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_CAP_CLAUDE_IP_PER_DAY');
}
export function SHIN_CAP_PRICE_DEVICE_PER_DAY(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_CAP_PRICE_DEVICE_PER_DAY');
}
export function SHIN_CAP_PRICE_IP_PER_DAY(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_CAP_PRICE_IP_PER_DAY');
}
export function SHIN_BARCODE_OWN_PRICES(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_BARCODE_OWN_PRICES');
}
export function SHIN_REPEAT_CACHE(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_REPEAT_CACHE');
}
export function SHIN_CATALOGUE_FIRST(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_CATALOGUE_FIRST');
}
export function SHIN_RANGE_ASK_MONTHLY_CAP(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_RANGE_ASK_MONTHLY_CAP');
}
export function SHIN_RANGE_ASK_CEILING_CENTS(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_RANGE_ASK_CEILING_CENTS');
}
export function SHIN_RANGE_ASK_STORE_PATH(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_RANGE_ASK_STORE_PATH');
}
export function SHIN_PACK_READ_MONTHLY_CAP(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_PACK_READ_MONTHLY_CAP');
}
export function SHIN_PACK_READ_STORE_PATH(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_PACK_READ_STORE_PATH');
}
/** Comma-separated device ids the server treats as developers: the Claude read of the pack is developer-only. */
export function SHIN_DEVELOPER_DEVICES(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_DEVELOPER_DEVICES');
}
export function PORT(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'PORT');
}
/** The address the server listens on. Unset, loopback only: the Cloudflare tunnel runs on this machine. */
export function SHIN_BIND_HOST(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_BIND_HOST');
}
export function SHIN_CATALOGUE(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_CATALOGUE');
}
export function SHIN_US_NAMES_INDEX(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_US_NAMES_INDEX');
}
export function SHIN_VECTORS(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_VECTORS');
}
export function SHIN_USER_CATALOGUE(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_USER_CATALOGUE');
}
export function SHIN_SCANS(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_SCANS');
}
export function SHIN_PRICES(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_PRICES');
}
export function SHIN_EXCLUDED_SOURCES(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_EXCLUDED_SOURCES');
}
export function SHIN_ICECAT_NO_AI(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_ICECAT_NO_AI');
}
export function SHIN_GAPS(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_GAPS');
}
export function SHIN_OVERPASS(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_OVERPASS');
}
export function SHIN_CORRECTIONS(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_CORRECTIONS');
}
export function SHIN_PYTHON(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_PYTHON');
}
export function SHIN_PLUS_TRUST_CLIENT(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_PLUS_TRUST_CLIENT');
}

export function SHIN_RATE_DOOR_IP_PER_10MIN(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_RATE_DOOR_IP_PER_10MIN');
}

export function SHIN_RATE_DOOR_IP_PER_DAY(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_RATE_DOOR_IP_PER_DAY');
}

export function SHIN_FREE_SCANS_PER_IP_DAY(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_FREE_SCANS_PER_IP_DAY');
}

export function SHIN_SHOPPER_VOICE(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_SHOPPER_VOICE');
}

export function SHIN_BRIDGE(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_BRIDGE');
}

export function SHIN_REUSE_PORT(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_REUSE_PORT');
}

export function SHIN_WARM_CACHES(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_WARM_CACHES');
}

export function SHIN_NETWORK_SALT(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_NETWORK_SALT');
}

export function SHIN_BACKUP_DIR(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_BACKUP_DIR');
}

export function SHIN_HEALTH_DIR(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_HEALTH_DIR');
}

export function SHIN_WATCH_MIN_FREE_GB(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_WATCH_MIN_FREE_GB');
}

export function SHIN_WATCH_OPENPRICES_DAYS(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_WATCH_OPENPRICES_DAYS');
}

export function REVENUECAT_SECRET_KEY(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'REVENUECAT_SECRET_KEY');
}
export function SHIN_ADMIN_TOKEN(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_ADMIN_TOKEN');
}
export function SHIN_DATA_DIR(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_DATA_DIR');
}
export function SHIN_PHOTOS(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_PHOTOS');
}
export function SHIN_PHOTO_RETENTION_DAYS(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_PHOTO_RETENTION_DAYS');
}
export function SHIN_PEOPLE_DB(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_PEOPLE_DB');
}
export function SHIN_INVITE_CODE(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_INVITE_CODE');
}
export function SHIN_INVITES(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_INVITES');
}
export function SHIN_REQUIRE_DB(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_REQUIRE_DB');
}
export function VOYAGE_API_KEY(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'VOYAGE_API_KEY');
}
export function BESTBUY_API_KEY(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'BESTBUY_API_KEY');
}
export function BESTBUY_API_BASE(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'BESTBUY_API_BASE');
}
export function EBAY_API_BASE(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'EBAY_API_BASE');
}
export function EBAY_ENV(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'EBAY_ENV');
}
export function EBAY_CLIENT_ID(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'EBAY_CLIENT_ID');
}
export function EBAY_APP_ID(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'EBAY_APP_ID');
}
export function EBAY_CLIENT_SECRET(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'EBAY_CLIENT_SECRET');
}
export function EBAY_CERT_ID(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'EBAY_CERT_ID');
}
export function SOLDCOMPS_API_KEY(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SOLDCOMPS_API_KEY');
}
export function SOLDCOMPS_API_BASE(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SOLDCOMPS_API_BASE');
}

export function SHIN_APP_MIN_VERSION(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_APP_MIN_VERSION');
}

export function SHIN_APP_FEATURES_OFF(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return raw(env, 'SHIN_APP_FEATURES_OFF');
}

/* eslint-enable @typescript-eslint/naming-convention */
