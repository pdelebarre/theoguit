// Fails if the entry JS chunk referenced by dist/index.html contains "supabase".
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const m = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/);
if (!m) throw new Error('entry script not found in dist/index.html');
const file = join(dist, m[1].replace(/^\.?\//, ''));
const code = readFileSync(file, 'utf8');
if (/supabase/i.test(code)) {
  console.error(`FAIL: ${m[1]} contains "supabase"`);
  process.exit(1);
}
console.log(`OK: entry chunk ${m[1]} does not contain "supabase"`);
