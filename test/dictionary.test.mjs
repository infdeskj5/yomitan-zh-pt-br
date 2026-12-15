import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCorrections, parseCorrections } from '../src/corrections.mjs';
import { crxToZip, parseUpdateManifest, validateEntries } from '../src/extension.mjs';
import { formatDefinition, markPinyin, plainDefinition } from '../src/format.mjs';

const entries = [
  { simplified: '阿根廷', traditional: '阿根廷', pinyin: 'ā gēn tín', definitions: ['Japão'] },
  { simplified: '阿根廷', traditional: '阿根廷', pinyin: 'ā gēn tíng', definitions: ['Argentina'] },
  { simplified: '银行', traditional: '銀行', pinyin: 'yín háng', definitions: ['banco', 'classificadores: 個|个[ge4]'] },
];

test('remove drops only the wrong definition, and the entry once empty', () => {
  const { entries: out, report } = applyCorrections(entries, [{ action: 'remove', word: '阿根廷', wrong: 'Japão' }]);
  assert.deepEqual(out, entries.slice(1));
  assert.equal(report[0].hits, 1);
});

test('replace works by traditional form and by the displayed text, leaving the input untouched', () => {
  const rule = { action: 'replace', word: '銀行', wrong: 'classificadores: 個|个[gè]', right: 'ok' };
  assert.deepEqual(applyCorrections(entries, [rule]).entries[2].definitions, ['banco', 'ok']);
  assert.equal(entries[2].definitions.length, 2);
});

test('pinyin limits a rule, and unmatched rules are reported', () => {
  const rules = [{ action: 'remove', word: '阿根廷', wrong: 'Japão', pinyin: 'ā gēn tíng' }];
  const { entries: out, report } = applyCorrections(entries, rules);
  assert.equal(out.length, 3);
  assert.deepEqual([report[0].hits, report[0].available], [0, ['Argentina']]);
});

test('mistakes in corrections.json are explained', () => {
  const file = (rule) => JSON.stringify({ corrections: [rule] });
  assert.throws(() => parseCorrections('{"corrections": [{} {}]}'), /missing comma/);
  assert.throws(() => parseCorrections(file({ action: 'replace', word: '你', wrong: 'x' })), /#1 \(你\): "right" is required/);
  assert.throws(() => parseCorrections(file({ action: 'remove', word: '你', wrogn: 'x' })), /unknown field "wrogn"/);
  assert.equal(parseCorrections(file({ action: 'remove', word: '你', wrong: 'x' })).length, 1);
});

test('numbered pinyin', () => {
  const cases = {
    'A1 gen1 ting2': 'Ā gēn tíng', 'lu:4': 'lǜ', 'yan2 lu : 4 shi1': 'yán lǜ shī', 'lu:e4': 'lüè', xiong2: 'xióng', hou4: 'hòu',
    gui4: 'guì', liu2: 'liú', ma5: 'ma', 'na3 r5': 'nǎ r', zhuang4: 'zhuàng', 'nu:3': 'nǚ',
  };
  for (const [input, output] of Object.entries(cases)) assert.equal(markPinyin(input), output);
  assert.equal(plainDefinition('também [di4] (1942)[nota]'), 'também [dì] (1942)[nota]');
});

test('references become links', () => {
  const nodes = formatDefinition('variante de 會水|会水[hui4 shui3] e só');
  assert.deepEqual(nodes.map((n) => n.content ?? n), ['variante de ', '會水', '|', '会水', '[huì shuǐ] e só']);
  assert.equal(formatDefinition('menos que, <'), 'menos que, <');
});

test('Chrome Web Store files', () => {
  const xml = '<gupdate protocol="2.0"><app status="ok"><updatecheck codebase="https://x/a.crx" hash_sha256="ab" version="1.2"/></app></gupdate>';
  assert.deepEqual(parseUpdateManifest(xml), { version: '1.2', url: 'https://x/a.crx', sha256: 'ab' });
  assert.throws(() => parseUpdateManifest('<updatecheck status="noupdate"/>'), /did not offer/);
  const crx = Buffer.concat([Buffer.from('Cr24'), Buffer.from([3, 0, 0, 0, 2, 0, 0, 0]), Buffer.from('hhPK')]);
  assert.equal(crxToZip(crx).toString(), 'PK');
  assert.throws(() => crxToZip(Buffer.from('<html>......')), /Not a CRX3/);
  assert.throws(() => validateEntries(entries, 4), /declares 4/);
});
