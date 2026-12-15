import { readFile } from 'node:fs/promises';
import { plainDefinition } from './format.mjs';

const ALLOWED = new Set(['action', 'word', 'wrong', 'right', 'pinyin', 'note']);
const clean = (s) => s.normalize('NFC').trim().replace(/\s+/g, ' ');
const cleanPinyin = (s) => clean(s).toLowerCase().replace(/[\s'’]/g, '');

export function parseCorrections(text) {
  let data;
  try {
    data = JSON.parse(text.replace(/^﻿/, ''));
  } catch (error) {
    throw new Error(
      `corrections.json is not valid JSON: ${error.message}\n` +
        'Usual causes: a missing comma between two { } blocks, an extra comma after the last one, or a missing quote.',
    );
  }
  if (!Array.isArray(data?.corrections)) throw new Error('corrections.json must contain a "corrections" list.');
  data.corrections.forEach((rule, i) => {
    const fail = (message) => {
      throw new Error(`corrections.json, correction #${i + 1} (${rule?.word ?? '?'}): ${message}`);
    };
    if (!rule || typeof rule !== 'object' || Array.isArray(rule)) fail('must be a { } block.');
    for (const key of Object.keys(rule)) if (!ALLOWED.has(key)) fail(`unknown field "${key}".`);
    if (rule.action !== 'remove' && rule.action !== 'replace') fail('"action" must be "remove" or "replace".');
    const required = rule.action === 'replace' ? ['word', 'wrong', 'right'] : ['word', 'wrong'];
    for (const key of required) {
      if (typeof rule[key] !== 'string' || !rule[key].trim()) fail(`"${key}" is required.`);
    }
    if (rule.action === 'remove' && 'right' in rule) fail('"right" is only used with "replace".');
    if ('pinyin' in rule && (typeof rule.pinyin !== 'string' || !rule.pinyin.trim())) fail('"pinyin" must be text.');
  });
  return data.corrections;
}

export const loadCorrections = async (path) => parseCorrections(await readFile(path, 'utf8'));

/** Returns corrected copies. An entry whose last definition is removed is dropped. */
export function applyCorrections(entries, rules) {
  const byWord = new Map();
  for (const rule of rules) {
    const word = clean(rule.word);
    if (!byWord.has(word)) byWord.set(word, []);
    byWord.get(word).push(rule);
  }
  const hits = new Map(rules.map((rule) => [rule, 0]));
  const available = new Map(rules.map((rule) => [rule, []]));

  const result = [];
  for (const entry of entries) {
    const matching = [...new Set([entry.simplified, entry.traditional])]
      .flatMap((form) => byWord.get(form.normalize('NFC')) ?? [])
      .filter((rule) => !rule.pinyin || cleanPinyin(rule.pinyin) === cleanPinyin(entry.pinyin));
    if (!matching.length) {
      result.push(entry);
      continue;
    }
    let definitions = entry.definitions;
    for (const rule of new Set(matching)) {
      available.get(rule).push(...definitions.map(plainDefinition));
      const wrong = clean(rule.wrong);
      definitions = definitions.flatMap((definition) => {
        // Accept both the source text and the text as displayed in Yomitan.
        if (clean(definition) !== wrong && clean(plainDefinition(definition)) !== wrong) return [definition];
        hits.set(rule, hits.get(rule) + 1);
        return rule.action === 'replace' ? [rule.right.trim()] : [];
      });
    }
    if (definitions.length) result.push({ ...entry, definitions });
  }
  const report = rules.map((rule) => ({ rule, hits: hits.get(rule), available: available.get(rule) }));
  return { entries: result, report };
}
