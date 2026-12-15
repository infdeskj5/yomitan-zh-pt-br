// Quick check of corrections.json, without downloading anything.
import { loadCorrections } from './corrections.mjs';

try {
  const rules = await loadCorrections(new URL('../corrections.json', import.meta.url));
  console.log(`corrections.json is valid: ${rules.length} correction(s).`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
