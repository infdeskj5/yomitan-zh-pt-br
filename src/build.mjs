import { createHash } from 'node:crypto';
import { appendFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import builder from 'yomichan-dict-builder';
import { applyCorrections, loadCorrections } from './corrections.mjs';
import { EXTENSION_ID, downloadExtension, getLatest } from './extension.mjs';
import { entryContent } from './format.mjs';

const { Dictionary, DictionaryIndex, TermEntry } = builder;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BUILD = join(ROOT, 'build');
const REPO_URL = `https://github.com/${process.env.GITHUB_REPOSITORY || 'infdeskj5/yomitan-zh-pt-br'}`;
const LATEST = `${REPO_URL}/releases/latest/download`;
const ZIP_NAME = 'yomitan-zh-pt-br.zip';
const TAGS = {
  chengyu: ['chengyu', 'Chengyu (成语): expressão idiomática clássica'],
  ditado: ['ditado', 'Ditado popular'],
  expressao: ['expressão', 'Expressão'],
};

/** Changes whenever something in this repository that affects the dictionary changes. */
async function hashInputs() {
  const sources = (await readdir(join(ROOT, 'src'))).sort().map((name) => `src/${name}`);
  const hash = createHash('sha256');
  for (const path of ['corrections.json', 'package-lock.json', ...sources]) {
    hash.update(`${path}\0`).update(await readFile(join(ROOT, path))).update('\0');
  }
  return hash.digest('hex');
}

const readPrevious = async () =>
  process.env.PREVIOUS_BUILD_INFO ? JSON.parse(await readFile(process.env.PREVIOUS_BUILD_INFO, 'utf8')) : null;

const setOutput = async (name, value) => {
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
};

/** Year.month.day.time (UTC). Yomitan compares it number by number, so it must always grow. */
const makeRevision = (date) =>
  date.toISOString().slice(0, 16).replace(/[-T]/g, '.').replace(':', '');

const rules = await loadCorrections(join(ROOT, 'corrections.json'));
const [latest, inputsHash, previous] = await Promise.all([getLatest(), hashInputs(), readPrevious()]);
console.log(`Chrome Web Store: ${latest.version}. Last release: ${previous?.extensionVersion ?? 'none'}.`);

if (previous?.crxSha256 === latest.sha256 && previous.inputsHash === inputsHash) {
  console.log('Nothing changed.');
  await setOutput('changed', 'false');
} else {
  await build();
}

async function build() {
  const { entries: source, metadata, license } = await downloadExtension(latest);
  if (previous && source.length < previous.sourceEntries * 0.9) {
    throw new Error(`Entries fell from ${previous.sourceEntries} to ${source.length}; refusing to publish.`);
  }
  const { entries, report } = applyCorrections(source, rules);
  for (const { rule, hits, available } of report) {
    const name = `${rule.action} ${rule.word} > ${rule.wrong}`;
    if (hits) console.log(`Correction applied: ${name}`);
    else console.log(`::warning::Correction not needed or not matching: ${name}. Current definitions: ${available.join(' / ') || 'word not found'}`);
  }

  const dictionary = new Dictionary({ fileName: ZIP_NAME });
  for (const [name, notes] of Object.values(TAGS)) {
    await dictionary.addTag({ name, category: 'expression', sortingOrder: 0, notes, popularityScore: 0 });
  }
  // Within one word, keep the order in which the extension lists its readings.
  const seen = new Map();
  for (const [i, entry] of entries.entries()) {
    const position = seen.get(entry.simplified) ?? 0;
    seen.set(entry.simplified, position + 1);
    const term = new TermEntry(entry.traditional)
      .setReading(entry.pinyin.normalize('NFC'))
      .setDefinitionTags(TAGS[entry.type]?.[0] ?? '')
      .setPopularity(-position)
      .setSequenceNumber(i + 1)
      .addDetailedDefinition(entryContent(entry));
    await dictionary.addTerm(term.build());
    if (entry.simplified !== entry.traditional) await dictionary.addTerm(term.setTerm(entry.simplified).build());
  }

  const revision = makeRevision(new Date());
  const index = new DictionaryIndex()
    .setTitle('Dicionário Chinês–Português (zh-pt-BR)')
    .setRevision(revision)
    .setAuthor('Chinês Já; CC-CEDICT; WikDict/Wiktionary (conversão: infdeskj5)')
    .setUrl(REPO_URL)
    .setDescription(
      `Conversão não oficial, para Yomitan, do banco de dados da extensão "Dicionário Chinês Português — Chinês Já", versão ${latest.version}. ` +
        'Grande parte das definições foi traduzida do inglês por IA, sem revisão humana integral. Dados sob CC BY-SA 4.0.',
    )
    .setAttribution(
      [
        'Dados sob CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/',
        'Chinês Já: https://www.chinesja.com.br/p/tradutor-chines-portugues-dicionario.html',
        'CC-CEDICT e colaboradores, distribuído por MDBG; CEDICT original © 1997, 1998 Paul Andrew Denisowski: https://cc-cedict.org/',
        'Colaboradores do Wiktionary, via DBnary, WikDict (Karl Bartel) e FreeDict: https://www.wikdict.com/page/about',
        `Modificações: conversão para o formato Yomitan e correções listadas em ${REPO_URL}/blob/main/corrections.json`,
        'Sem vínculo com os autores originais nem endosso deles.',
      ].join('\n'),
    )
    .setSequenced(true)
    .setSourceLanguage('zh')
    .setTargetLanguage('pt')
    .setIsUpdatable(true)
    .setIndexUrl(`${LATEST}/index.json`)
    .setDownloadUrl(`${LATEST}/${ZIP_NAME}`)
    .build();
  await dictionary.setIndex(index);

  await rm(BUILD, { recursive: true, force: true });
  await mkdir(BUILD, { recursive: true });
  const stats = await dictionary.export(BUILD);
  const info = {
    revision,
    extensionVersion: latest.version,
    databaseVersion: metadata.version,
    crxSha256: latest.sha256,
    inputsHash,
    sourceEntries: source.length,
    entries: entries.length,
  };
  await writeFile(join(BUILD, 'index.json'), JSON.stringify(index, null, 2));
  await writeFile(join(BUILD, 'build-info.json'), JSON.stringify(info, null, 2));
  await writeFile(join(BUILD, 'LICENSE-DATA.md'), license);

  const applied = report.filter((r) => r.hits).map(({ rule }) =>
    `- ${rule.word}: ~~${rule.wrong}~~${rule.action === 'replace' ? ` → ${rule.right}` : ' (removida)'}`);
  await writeFile(
    join(ROOT, 'build', 'notes.md'),
    [
      `Convertido da versão **${latest.version}** da extensão [Chinês Já](https://chromewebstore.google.com/detail/${EXTENSION_ID}).`,
      '',
      `**Para instalar:** baixe \`${ZIP_NAME}\` e importe no Yomitan, sem descompactar.`,
      '',
      `${entries.length.toLocaleString('pt-BR')} verbetes. Correções aplicadas: ${applied.length || 'nenhuma'}.`,
      ...applied,
      '',
      'Dados: Chinês Já, CC-CEDICT e WikDict/Wiktionary, sob [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Conversão não oficial.',
    ].join('\n'),
  );
  await setOutput('changed', 'true');
  await setOutput('revision', revision);
  await setOutput('version', latest.version);
  console.log(`Built revision ${revision}: ${entries.length} entries, ${stats.termCount} terms.`);
}
