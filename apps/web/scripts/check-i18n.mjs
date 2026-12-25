// Fails when a text in the app has no Khmer translation, a translation is unused, or {placeholders} differ.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src', import.meta.url));
const files = readdirSync(src, { recursive: true }).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('i18n.km.ts'));
const code = files.map((f) => readFileSync(join(src, f), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
const km = new Map([...readFileSync(join(src, 'i18n.km.ts'), 'utf8').matchAll(/^ {2}'((?:[^'\\]|\\.)*)': '((?:[^'\\]|\\.)*)',$/gm)].map((m) => [m[1], m[2]]));

const vars = (s) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
// Direct texts: t('...') and both sides of t(x ? '...' : '...').
const used = new Set();
for (const m of code.matchAll(/\bt\(\s*(?:[^'()]*\?\s*)?'([^']+)'(?:\s*:\s*'([^']+)')?/g)) for (const s of [m[1], m[2]]) if (s) used.add(s);

const problems = [
  ...[...used].filter((s) => !km.has(s)).map((s) => `No Khmer translation: ${s}`),
  ...[...km.keys()].filter((s) => !code.includes(`'${s}'`)).map((s) => `Unused translation: ${s}`),
  ...[...km].filter(([en, k]) => vars(en) !== vars(k)).map(([en]) => `Different {placeholders}: ${en}`),
];
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Translations OK: ${km.size} texts`);
