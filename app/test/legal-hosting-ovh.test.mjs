/**
 * The hosting flag in legal/document.js: HOSTING = 'mac' is what is live, 'ovh' is the wording for the move
 * to OVHcloud (Beauharnois, Quebec). Both settings must render; flipping the constant is the whole cutover.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { HOSTING, legalBodyHtml, legalPageHtml } from '../public/js/legal/document.js';

const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/\s+/g, ' ');

test('live default is the Oracle hosting wording (the server moved to Oracle Cloud, Chicago, on 2026-11-28)', () => {
  assert.equal(HOSTING, 'oracle');
  for (const lang of ['en', 'fr']) {
    const live = plain(legalBodyHtml(lang));
    assert.ok(!/OVH/.test(live), `${lang}: no OVHcloud while hosting is oracle`);
    assert.match(live, /Oracle Cloud/);
    assert.equal(legalBodyHtml(lang), legalBodyHtml(lang, { hosting: 'oracle' }));
  }
});

test('ovh names OVHcloud and no longer says the server is outside Quebec', () => {
  const en = plain(legalBodyHtml('en', { hosting: 'ovh' }));
  const fr = plain(legalBodyHtml('fr', { hosting: 'ovh' }));
  assert.match(en, /OVHcloud \(OVH Hosting Inc\., a Canadian company\) hosts Pexi's server and its databases/);
  assert.match(en, /Beauharnois, Quebec/);
  assert.match(en, /kept in Quebec, Canada/);
  assert.doesNotMatch(en, /outside Quebec/);
  assert.doesNotMatch(en, /Outside your province/);
  assert.match(en, /store or process data outside Canada, including in the United States/);
  assert.match(fr, /OVHcloud \(OVH Hosting Inc\., une société canadienne\) héberge le serveur de Pexi/);
  assert.match(fr, /Beauharnois, au Québec/);
  assert.match(fr, /gardées au Québec, au Canada/);
  assert.doesNotMatch(fr, /extérieur du Québec/);
  assert.match(fr, /aux États-Unis/);
});

test('oracle names Oracle Cloud in Chicago and says the data is kept outside Canada', () => {
  const en = plain(legalBodyHtml('en', { hosting: 'oracle' }));
  const fr = plain(legalBodyHtml('fr', { hosting: 'oracle' }));
  assert.match(en, /Oracle Cloud hosts Pexi's server and its databases in its data centre in Chicago, United States/);
  assert.match(en, /Cloudflare, which carries your requests, Oracle Cloud, which hosts Pexi's server, and RevenueCat/);
  assert.match(en, /the data Pexi stores is kept outside Canada/);
  assert.doesNotMatch(en, /Outside your province/);
  assert.doesNotMatch(en, /OVH|Beauharnois/);
  assert.match(fr, /Oracle Cloud héberge le serveur de Pexi et ses bases de données dans son centre de données de Chicago, aux États-Unis/);
  assert.match(fr, /gardées à l’extérieur du Canada/);
  assert.doesNotMatch(fr, /OVH|Beauharnois/);
  for (const lang of ['en', 'fr']) {
    const page = legalPageHtml(lang, undefined, 'oracle');
    assert.ok(page.includes(legalBodyHtml(lang, { hosting: 'oracle' })));
    const backup = lang === 'en' ? /Cloudflare also stores an encrypted backup copy of the server/ : /Cloudflare conserve aussi une copie de sauvegarde chiffrée du serveur/;
    assert.match(plain(legalBodyHtml(lang, { hosting: 'oracle' })), backup);
  }
});

test('ovh keeps the backup and retention wording and the hosted page picks it up', () => {
  for (const lang of ['en', 'fr']) {
    const mac = plain(legalBodyHtml(lang));
    const ovh = plain(legalBodyHtml(lang, { hosting: 'ovh' }));
    const backup = lang === 'en' ? /Cloudflare also stores an encrypted backup copy of the server/ : /Cloudflare conserve aussi une copie de sauvegarde chiffrée du serveur/;
    assert.match(ovh, backup);
    const retention = lang === 'en' ? /Backups of the server can hold a copy for longer/ : /Les sauvegardes du serveur peuvent garder une copie plus longtemps/;
    assert.match(ovh, retention);
    assert.notEqual(mac, ovh);
    const page = legalPageHtml(lang, undefined, 'ovh');
    assert.ok(page.includes(legalBodyHtml(lang, { hosting: 'ovh' })));
    assert.ok(!page.includes(legalBodyHtml(lang)));
  }
});
