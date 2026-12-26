/**
 * Bank cards and ID never leave the phone (public/js/private-card.js), and nothing in the app uses syntax the oldest
 * iPhone it supports cannot parse.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

import { privateCard } from '../public/js/private-card.js';

test('bank cards are spotted, however the number is read', () => {
  for (const lines of [
    ['VISA', '4500 1234 5678 9010', 'JANE DOE'], // four groups: a card even with a digit misread
    ['4111111111111111'], ['4111', '1111', '1111', '1111', 'JANE DOE'], ['3782 822463 10005', 'AMERICAN EXPRESS'],
    ['TD', 'DEBIT', 'VISA', 'JANE DOE'], ['RBC Royal Bank', 'Interac'], ['mastercard', 'VALID THRU 09/28', 'J DOE'], ['MEMBER SINCE 19', 'VALID THRU', '04/29', 'J DOE'],
    ['BANQUE NATIONALE', 'MasterCard', 'VALIDE JUSQU’À', '09/28'],
  ]) assert.equal(privateCard(lines), 'bank', lines.join(' | '));
});

test('ID cards are spotted in English and French', () => {
  for (const lines of [
    ['DRIVER LICENCE', 'PERMIS DE CONDUIRE', 'ONTARIO'], ["DRIVER'S LICENSE", 'CALIFORNIA'], ['DRIVER’S LICENCE', 'DOE, JANE'], ['Health card', 'Ontario', '1234 567 890'],
    ['RÉGIE DE L’ASSURANCE MALADIE', 'DOEJ 1234 5678'], ['PASSPORT', 'Surname DOE', 'Nationality CANADIAN'], ['P<CANDOE<<JANE<<<<<<<<<<<<'],
    ['SOCIAL INSURANCE NUMBER', '123 456 789'], ['DOB 1990/01/02', 'SEX F', 'HGT 165 cm', 'EXP 2028/01/02', 'DOE JANE'], ['Permis de conduire', 'Québec'],
  ]) assert.equal(privateCard(lines), 'id', lines.join(' | '));
});

test('things in a store are not cards', () => {
  for (const lines of [
    ['NATREL', '2%', '1 L'], ['VISA', 'Gift card', '$50'], ['Carte-cadeau', 'Mastercard prépayée'], ['SAVE $2.00', 'VALID THRU 01/31/27'], ['VISA', 'MasterCard', 'Interac', 'We accept'],
    ['PASSPORT', 'Blended Scotch Whisky', '750 mL'], ['Passport holder', 'Leather', '$19.99'], ["Driver's licence test guide", '$14.99'], ['0 55773 00079 5'], ['IMEI', '356938035643809', 'iPhone 15'],
    ['Taille M', 'Sex and the City', '19.99'], ['BANANAS 1.99', 'TOTAL 1.99', 'VISA', 'TD'], ['EXP 2027/03', 'Tylenol', '500 mg'], ['Best before', '12/27'], ['River Rock Bank Shot', 'Golf balls'],
    ['EXIT', 'SORTIE'], ['Height 45 cm', 'Lamp'], [], [7, null, ''],
  ]) assert.equal(privateCard(lines), null, lines.join(' | '));
  assert.equal(privateCard(undefined), null);
});

test('no script uses a lookbehind: iOS 16.0 to 16.3 cannot parse one, and the app would not start', () => {
  const root = fileURLToPath(new URL('../public/', import.meta.url));
  const files = readdirSync(root, { recursive: true }).map(String).filter((f) => /\.(?:m?js|html)$/.test(f));
  assert.ok(files.length > 50);
  const bad = files.filter((f) => /\(\?<[!=]/.test(readFileSync(join(root, f), 'utf8')));
  assert.deepEqual(bad, []);
});
