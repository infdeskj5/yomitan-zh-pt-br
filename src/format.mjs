const MARKS = ['', '̄', '́', '̌', '̀', ''];

function markSyllable(letters, tone) {
  const s = letters.replace(/u:|v/g, 'ü').replace(/U:|V/g, 'Ü');
  const at = [/[ae]/i, /o(?=u)/i, /[iouü](?![iouü])/i, /[mn]/i].map((re) => s.search(re)).find((i) => i >= 0);
  if (at === undefined) return s;
  return (s.slice(0, at + 1) + MARKS[tone] + s.slice(at + 1)).normalize('NFC');
}

/** "A1 gen1 ting2" -> "Ā gēn tíng". The source sometimes writes "lu:4" as "lu : 4". */
export const markPinyin = (text) =>
  text.replace(/([ln]u)\s*:\s*(?=e?[1-5])/gi, '$1:').replace(/([a-zü:]+)([1-5])/gi, (_, letters, tone) => markSyllable(letters, Number(tone)));

const BRACKETS = /\[([^[\]]*(?:[a-zü:]|: )[1-5][^[\]]*)\]/gi;
const WORD = '[\\p{Script=Han}A-Za-z0-9〇·・，、：？！…—]+';
const REFERENCE = new RegExp(`(${WORD}(?:\\|${WORD})?)(?=\\[[^[\\]]*(?:[a-zü:]|: )[1-5][^[\\]]*\\])`, 'giu');

/** A definition as the reader sees it, as plain text. */
export const plainDefinition = (text) => text.replace(BRACKETS, (_, pinyin) => `[${markPinyin(pinyin)}]`);

/** Same text, with the Chinese words it refers to turned into Yomitan links. */
export function formatDefinition(text) {
  const nodes = [];
  let offset = 0;
  const push = (s) => s && nodes.push(plainDefinition(s));
  for (const match of text.matchAll(REFERENCE)) {
    if (!/\p{Script=Han}/u.test(match[0])) continue;
    push(text.slice(offset, match.index));
    match[0].split('|').forEach((form, i) => {
      if (i) nodes.push('|');
      nodes.push({ tag: 'a', href: `?query=${encodeURIComponent(form)}&wildcards=off`, lang: 'zh', content: form });
    });
    offset = match.index + match[0].length;
  }
  push(text.slice(offset));
  return nodes.length === 1 ? nodes[0] : nodes;
}

export function entryContent(entry) {
  const { simplified, traditional } = entry;
  const headword = [];
  if (traditional !== simplified) headword.push({ tag: 'span', lang: 'zh-Hant', content: traditional }, '・');
  headword.push({ tag: 'span', lang: 'zh-Hans', content: simplified });

  const content = [
    { tag: 'div', data: { zhpt: 'headword' }, content: ['【', ...headword, '】'] },
    {
      tag: 'ul',
      data: { zhpt: 'definitions' },
      content: entry.definitions.map((definition) => ({ tag: 'li', content: formatDefinition(definition) })),
    },
  ];
  if (entry.literal) content.push({ tag: 'div', data: { zhpt: 'literal' }, content: `Literalmente: ${entry.literal}` });
  if (entry.examples?.length) {
    content.push({
      tag: 'ul',
      data: { zhpt: 'examples' },
      style: { listStyleType: "'例 '" },
      content: entry.examples.map(({ zh, pt }) => ({
        tag: 'li',
        content: [{ tag: 'span', lang: 'zh', content: zh }, ` — ${pt}`],
      })),
    });
  }
  return { type: 'structured-content', content: { tag: 'div', lang: 'pt', content } };
}
