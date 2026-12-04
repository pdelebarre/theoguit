// Fails if the entry JS chunk referenced by dist/index.html contains "supabase", "pitchy", mic engine or metronome code.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const m = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/);
if (!m) throw new Error('entry script not found in dist/index.html');
const file = join(dist, m[1].replace(/^\.?\//, ''));
const code = readFileSync(file, 'utf8');
// "theoguit.mic" (calibration key) and "echoCancellation" (getUserMedia constraints) only exist in src/mic.
// "theoguit.metronome" (settings key) only exists in src/metronome, loaded with the lazy /metronome route.
// supabase-js is detected by its client class names, not the word "supabase": the configured
// project URL (VITE_SUPABASE_URL, e.g. https://<ref>.supabase.co) is legitimately inlined in the entry.
const banned = [/GoTrueClient/, /PostgrestClient/, /FunctionsClient/, /supabase-js/i, /pitchy/i, /theoguit\.mic/, /echoCancellation/, /theoguit\.metronome/];
for (const re of banned) {
  if (re.test(code)) {
    console.error(`FAIL: ${m[1]} matches ${re}`);
    process.exit(1);
  }
}
console.log(`OK: entry chunk ${m[1]} has no supabase, pitchy, mic engine or metronome code`);
