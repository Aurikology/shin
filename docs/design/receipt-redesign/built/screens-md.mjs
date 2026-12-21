/**
 * Writes ../SCREENS.md: every tag in app/public/js/screen-tags.js, whether a shopper can reach it, whether the kit draws
 * it or we design it in the kit's style, whether it is converted, and where its picture is.
 *
 *   node docs/design/receipt-redesign/built/screens-md.mjs
 *
 * Reachable is worked out, not typed: a live tag in the app whose screen this build's flags allow, and for onboarding only the steps in FLOW and FOLLOW_UPS.
 * KIT and BUILT below are this redesign's own record; update them as screens are converted.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, '../../../../app/public/js/');
const { SCREEN_TAGS } = await import(pathToFileURL(APP + 'screen-tags.js').href);
const { FLOW, FOLLOW_UPS } = await import(pathToFileURL(APP + 'onboarding-flow.js').href);
// A screen the router refuses with this build's flags (the country picker while the market is pinned to Canada) has no
// way in: no row on You, and ?s= goes to the camera. Seen 2026-12-21, so it is not counted as reachable.
const { screenAllowed } = await import(pathToFileURL(APP + 'router.js').href);
const SHEET = new Set(['scanner', 'pad', 'great', 'good', 'fair', 'pricey', 'nophoto', 'progress', 'settings', 'welcome', 'guide', 'paywall', 'pastscans']);

/** Which kit screen each tag follows; a tag not listed is ours to design in the kit's style. */
const KIT = {
  a1: 'Welcome', a32: 'Scanner', a33: 'Scanner', a34: 'Scanner', a35: 'Scanner', a36: 'Scanner', a113: 'Scanner',
  a49: 'Price entry', a83: 'Price entry', a50: 'Price entry (store)',
  a100: 'Verdict', a101: 'Verdict', a102: 'Verdict', a98: 'Verdict (range)', a99: 'Search',
  a118: 'Activity', a66: 'Settings', a30: 'Deal rules', a67: 'Settings (region)', a92: 'Settings (region)', a93: 'Settings (region)',
  a58: 'History', a59: 'History', a60: 'History', a61: 'History', a62: 'History', a91: 'History', a110: 'History',
  a94: 'Plus', a95: 'Plus', a96: 'Plus', a112: 'Privacy', a52: 'Search', a107: 'Search', a47: 'Search', a48: 'Search',
};
/** Converted to the receipt design, with the sheet row that shows it when there is one. */
const BUILT = {
  a1: 'welcome', a24: '', a32: 'scanner', a33: 'scanner', a34: 'scanner', a49: 'pad', a100: 'great',
  a118: 'progress', a66: 'settings', a94: 'paywall', a96: 'paywall', a116: 'guide',
  a58: 'pastscans', a59: '', a61: '', a53: '', a54: '', a64: '',
  // The shared camera-sheet look (camera.css, 2026-12-21), seen on the recorded sheets of answer-sheets.json.
  a38: '', a42: '', a44: '', a52: '', a87: '', a90: '',
  a97: '',
  a73: '', a76: '',
  a71: '', a112: '', a30: '', a85: '', a86: '',
  a3: '', a4: '', a6: '', a117: '',
  a56: '', a57: '', a111: '', a62: '', a91: '', a110: '', a63: '',
  a41: '', a48: '', a98: '', a99: '', a101: '', a102: '', a107: '',
  a37: '', a45: '', a50: '', a51: '', a108: '', a114: '',
  a39: '', a40: '', a43: '', a46: '', a88: '', a89: '',
  // Camera states and overlays (2026-12-21 morning): candidates, earlier prices, pad choice (drawn only when switching
  // answers), correction toast, groceries banner, update screen, no feed, frozen frame.
  a35: '', a36: '', a47: '', a82: '', a83: '', a109: '', a113: '', a115: '',
  a55: '', a60: '', a65: '',
  a72: '', a74: '', a75: '', a95: '',
};

const rows = [];
let reach = 0; let inKit = 0; let ours = 0; let done = 0;
for (const [tag, e] of Object.entries(SCREEN_TAGS)) {
  const step = /data-step="([a-z_]+)"/.exec(e.sel ?? '')?.[1];
  const inApp = !e.retired && (e.file?.startsWith('app/public/') ?? false);
  const gated = inApp && e.route && e.route !== '*' && e.route !== 'onboarding' && !screenAllowed(e.route);
  const reachable = inApp && !gated && (e.route !== 'onboarding' || (step && (FLOW.includes(step) || FOLLOW_UPS.includes(step))));
  const why = e.retired ? 'retired' : !inApp ? 'not in the app' : gated ? 'no (switched off by a flag)' : reachable ? 'yes' : 'no (not in the flow)';
  const kit = KIT[tag] ?? (reachable ? 'ours' : '');
  const built = tag in BUILT;
  if (reachable) { reach += 1; if (KIT[tag]) inKit += 1; else ours += 1; if (built) done += 1; }
  const pic = BUILT[tag] && SHEET.has(BUILT[tag]) ? `sheet: ${BUILT[tag]}` : '';
  rows.push(`| ${tag} | ${e.title.replace(/\|/g, '/')} | ${why} | ${kit} | ${reachable ? (built ? 'yes' : 'no') : ''} | ${pic} |`);
}

const md = `# Every screen tag, and where the receipt redesign stands on it

Written by \`built/screens-md.mjs\` from \`app/public/js/screen-tags.js\`; do not edit by hand. Reachable is worked out:
a live tag in the app whose screen this build's flags allow, and for onboarding only the steps the flow shows (${FLOW.join(', ')}) and the follow-up questions
(${FOLLOW_UPS.join(', ')}). "Kit" names the kit screen a tag follows; "ours" means the kit has no such screen and it is drawn
in the kit's style. "Picture" points at the comparison sheet (\`built/screens.jpg\`).

**Counts:** ${Object.keys(SCREEN_TAGS).length} tags, ${Object.values(SCREEN_TAGS).filter((e) => e.retired).length} retired. Reachable ${reach}: ${inKit} in the kit, ${ours} ours to design. Converted ${done} of ${reach}.

| Tag | Screen | Reachable | Kit | Converted | Picture |
|---|---|---|---|---|---|
${rows.join('\n')}
`;
writeFileSync(join(HERE, '../SCREENS.md'), md);
console.log(`SCREENS.md: reachable ${reach}, in the kit ${inKit}, ours ${ours}, converted ${done}`);
