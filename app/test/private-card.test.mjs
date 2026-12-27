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

test('a package with a barcode or its own small print is not a card (D-399)', () => {
  // Every second line pairs a real barcode with loose digits that pass a card number's checksum.
  const code = '6917074111188';
  const beside = Array.from({ length: 1000 }, (_, i) => String(i).padStart(3, '0'));
  assert.deepEqual(beside.filter((n) => privateCard([code, n]) !== null), [], 'a number under the barcode');
  assert.deepEqual(beside.filter((n) => privateCard([n, '6 917074 111188']) !== null), [], 'a number over the barcode');
  assert.ok(beside.filter((n) => privateCard([n, code]) !== null).length <= 30, 'over a barcode read as one run, a few still look like a card read in pieces, and a card must not pass');
  assert.deepEqual(beside.filter((n) => privateCard(['6 917074 111188', n]) !== null), [], 'the barcode as it is printed');
  assert.deepEqual(beside.filter((n) => privateCard([`${code} ${n}`]) !== null), [], 'on one line');
  assert.deepEqual(beside.filter((n) => privateCard(['4 006381 333931', n]) !== null), [], 'a German one');
  const four = Array.from({ length: 10000 }, (_, i) => String(i).padStart(4, '0'));
  assert.deepEqual(four.filter((n) => privateCard(['6 28915 26473 9', n]) !== null), [], 'a twelve-digit one');
  for (const lines of [
    ['HAUT / TOP', 'EXP DD/MM/YYYY', 'Issued by the maker', 'Ingredients: sugar', 'Unisex', 'SEX: F'],
    ['DISCOVER more', 'Neo snacks', 'Ingrédients : sucre'], ['TEAR HERE <<<', 'Nutrition Facts', 'Chips'],
    ['Discover the taste', 'River bank honey', 'NET WT 340 g'], ['Nexus licence', 'EXP 2027', 'Height 20 cm', 'Made in China'],
  ]) assert.equal(privateCard(lines), null, lines.join(' | '));
});

test('a real card stays private with a package beside it', () => {
  for (const [lines, kind] of [
    [['Ingredients: sugar', '4500 1234 5678 9010'], 'bank'], [['6917074111188', '4111 1111 1111 1111'], 'bank'], [['6917074111188', '4111111111111111'], 'bank'],
    [['4111', '1111', '1111', '1111', '6917074111188'], 'bank'], [['411111111111', '1111'], 'bank'], [['Made in China', "DRIVER'S LICENCE"], 'id'],
    [['Ingrédients : sucre', 'VISA', 'DESJARDINS', 'JANE DOE'], 'bank'], [['Nutrition', 'DOE, JANE', 'DOB 1990/01/01', 'SEX F', 'HGT 160 cm', 'ISS 2020', 'EXP 2025'], 'id'],
    [['Made in China', 'PASSPORT', 'SURNAME DOE', 'GIVEN NAMES JANE', 'DATE OF BIRTH 01 JAN 1990', 'SEX F'], 'id'],
    [['Nutrition Facts', 'VISA', 'VALID THRU 09/28'], 'bank'], [['Ingredients', 'P<CANDOE<<JANE<<<<<<<<<<<<'], 'id'], [['DOE<<JANE<<<<<<<'], 'id'],
  ]) assert.equal(privateCard(lines), kind, lines.join(' | '));
});

test('a card number is spotted however the reader splits it (D-399)', () => {
  let seed = 7;
  const digit = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % 10; };
  const passes = (d) => [...d].reverse().reduce((s, c, i) => { const n = Number(c) * (i % 2 ? 2 : 1); return s + (n > 9 ? n - 9 : n); }, 0) % 10 === 0;
  const splits = [[16], [4, 4, 4, 4], [13, 3], [3, 13], [12, 4], [4, 12], [8, 8], [5, 4, 4, 3], [4, 9, 3], [1, 3, 4, 4, 4], [4, 4, 5, 3], [6, 10], [1, 15], [1, 12, 3]];
  for (let i = 0; i < 1500; i += 1) {
    const base = `${['4', '51', '55', '2221', '60', '65'][i % 6]}${Array.from({ length: 15 }, digit).join('')}`.slice(0, 15);
    const number = [...'0123456789'].map((d) => base + d).find(passes);
    for (const split of splits) {
      let at = 0;
      const parts = split.map((n) => number.slice(at, at += n));
      assert.equal(privateCard([parts.join(' ')]), 'bank', `${parts.join(' ')} on one line`);
      assert.equal(privateCard(parts), 'bank', `${parts.join(' | ')} on lines of its own`);
    }
  }
});

test('no script uses a lookbehind: iOS 16.0 to 16.3 cannot parse one, and the app would not start', () => {
  const root = fileURLToPath(new URL('../public/', import.meta.url));
  const files = readdirSync(root, { recursive: true }).map(String).filter((f) => /\.(?:m?js|html)$/.test(f));
  assert.ok(files.length > 50);
  const bad = files.filter((f) => /\(\?<[!=]/.test(readFileSync(join(root, f), 'utf8')));
  assert.deepEqual(bad, []);
});
