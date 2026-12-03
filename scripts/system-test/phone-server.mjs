/**
 * The phone lane's server: the app's own server from a built commit, holding only made-up products and prices
 * (the test suite's customer-data harness, unchanged). Every write goes to a temp folder. Prints PORT=<n>.
 *   node --no-warnings phone-server.mjs <path to that commit's app folder>
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const appDir = process.argv[2];
process.chdir(appDir);
const data = mkdtempSync(join(tmpdir(), 'pexi-phone-data-'));
for (const k of ['SHIN_DATA_DIR']) process.env[k] = data;
for (const [k, f] of [['SHIN_PEOPLE_DB', 'people.db'], ['SHIN_EVENTS', 'events.db'], ['SHIN_SHUTTER_DIR', 'shutter'], ['SHIN_HEALTH_DIR', 'health']]) process.env[k] = join(data, f);
const at = (p) => import(pathToFileURL(join(appDir, p)).href);
const H = await at('test/customer-data-harness.ts');
await H.startHarness('phone-lane');
if (process.env.PHONE_FREE_SCANS) process.env.SHIN_FREE_SCANS_PER_WEEK = process.env.PHONE_FREE_SCANS;
const { server } = await at('server.ts');
console.log(`CODES ${JSON.stringify({ taters: H.TATERS, fries: H.FRIES })}`);
console.log(`PORT=${server.address().port}`);
