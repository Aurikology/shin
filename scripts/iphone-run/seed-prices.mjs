// node seed-prices.mjs <built tree> <new file>: a prices file holding the one product the save check types, at three shops
// in each country (the simulator shops in the U.S. unless its region is changed). Since 8c358942 a product with no price
// gets no range, so without this the check has no answer to save. The prices are made up for the test server; the file is
// written beside the results and no other server reads it.
import { pathToFileURL } from 'node:url';
const [tree, file] = process.argv.slice(2);
const { openPrices } = await import(pathToFileURL(`${tree}/price/src/store.ts`).href);
const db = openPrices(file, { enforceSources: false });
const add = db.prepare(`INSERT INTO observation (code, seller, seller_sku, seller_name, seller_brand, price_cents, kind, currency, country, join_method, seen_on)
  VALUES ('0068100058611', ?, ?, 'Kraft Dinner Original 225g', 'Kraft', ?, 'shelf', ?, ?, 'gtin', ?)`);
const today = new Date().toISOString().slice(0, 10);
for (const [shop, cents, currency, country] of [
  ['walmart.ca', 147, 'CAD', 'CA'], ['loblaws', 199, 'CAD', 'CA'], ['metro', 179, 'CAD', 'CA'],
  ['walmart.com', 124, 'USD', 'US'], ['target.com', 149, 'USD', 'US'], ['kroger.com', 139, 'USD', 'US'],
]) add.run(shop, `gate-${shop}`, cents, currency, country, today);
db.close();
