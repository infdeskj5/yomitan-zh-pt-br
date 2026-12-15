import { createHash } from 'node:crypto';
import JSZip from 'jszip';

export const EXTENSION_ID = 'ghljppnojepokddjgfiofodongcboijm';
const UPDATE_URL =
  'https://clients2.google.com/service/update2/crx?prodversion=140.0.0.0&acceptformat=crx3' +
  `&x=${encodeURIComponent(`id=${EXTENSION_ID}&uc`)}`;

async function get(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).host}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 5000));
    }
  }
}

export function parseUpdateManifest(xml) {
  const tag = xml.match(/<updatecheck\b[^>]*>/)?.[0] ?? '';
  const attribute = (name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]?.replaceAll('&amp;', '&');
  const latest = { version: attribute('version'), url: attribute('codebase'), sha256: attribute('hash_sha256') };
  if (!latest.version || !latest.url || !latest.sha256) {
    throw new Error(`The Chrome Web Store did not offer the extension (was it removed?). Answer: ${xml.slice(0, 500)}`);
  }
  return latest;
}

/** Asks the Chrome Web Store for the current version without downloading the extension. */
export const getLatest = async () => parseUpdateManifest((await get(UPDATE_URL)).toString('utf8'));

/** A CRX3 file is a signed header followed by an ordinary zip. */
export function crxToZip(crx) {
  if (crx.toString('latin1', 0, 4) !== 'Cr24' || crx.readUInt32LE(4) !== 3) throw new Error('Not a CRX3 file.');
  return crx.subarray(12 + crx.readUInt32LE(8));
}

export async function downloadExtension(latest) {
  const crx = await get(latest.url);
  const sha256 = createHash('sha256').update(crx).digest('hex');
  if (sha256 !== latest.sha256) throw new Error(`Corrupted download: expected ${latest.sha256}, got ${sha256}.`);
  const zip = await JSZip.loadAsync(crxToZip(crx));
  const text = (path) => {
    const file = zip.file(path);
    if (!file) throw new Error(`${path} is missing from the extension; its format has probably changed.`);
    return file.async('string');
  };

  const license = await text('LICENSE-DATA.md');
  if (!license.includes('creativecommons.org/licenses/by-sa/4.0')) {
    throw new Error('The extension no longer declares CC BY-SA 4.0 for its data. Review the licence before publishing.');
  }

  const metadata = JSON.parse(await text('data/metadata.json'));
  const paths = Object.keys(zip.files).filter((p) => /^data\/runtime\/records\/\d+\.json$/.test(p)).sort();
  const entries = (await Promise.all(paths.map(async (p) => JSON.parse(await text(p))))).flat();
  validateEntries(entries, metadata.entries);
  return { entries, metadata, license };
}

export function validateEntries(entries, expectedCount) {
  if (!entries.length || entries.length !== expectedCount) {
    throw new Error(`Found ${entries.length} entries but the extension declares ${expectedCount}.`);
  }
  const isText = (s) => typeof s === 'string' && s.trim() !== '';
  for (const e of entries) {
    const valid =
      isText(e.simplified) && isText(e.traditional) && isText(e.pinyin) &&
      Array.isArray(e.definitions) && e.definitions.length > 0 && e.definitions.every(isText);
    if (!valid) throw new Error(`Unexpected entry format: ${JSON.stringify(e).slice(0, 300)}`);
  }
}
