// Fails when a text in the app has no Khmer translation, a translation is unused, or {placeholders} differ.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src', import.meta.url));
const files = readdirSync(src, { recursive: true }).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('i18n.km.ts'));
const code = files.map((f) => readFileSync(join(src, f), 'utf8')).join('\n').replace(/(?<![\w/'`])\/\*[\s\S]*?\*\//g, '');
// API error messages pass through t(error) at runtime.
const apiSrc = fileURLToPath(new URL('../../api/src', import.meta.url));
const server = readdirSync(apiSrc, { recursive: true })
  .filter((file) => file.endsWith('.ts'))
  .map((file) => readFileSync(join(apiSrc, file), 'utf8')).join('\n');
const km = new Map([...readFileSync(join(src, 'locales/i18n.km.ts'), 'utf8').matchAll(/^ {2}'((?:[^'\\]|\\.)*)': '((?:[^'\\]|\\.)*)',$/gm)].map((m) => [m[1], m[2]]));

const vars = (s) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
// Direct texts: t('...') and both sides of t(x ? '...' : '...').
const used = new Set();
// Read all feature modules after the original platform module was split.
for (const [, message] of server.matchAll(/throw new \w+Exception\('([^']+)'\)/g)) used.add(message);
for (const m of code.matchAll(/\bt\(\s*(?:[^'()]*\?\s*)?'([^']+)'(?:\s*:\s*'([^']+)')?/g)) for (const s of [m[1], m[2]]) if (s) used.add(s);
// Every string inside the brackets of t(...), also in a choice inside a choice. Comparisons such as x === 'done' are not texts.
for (const { index } of code.matchAll(/\bt\(/g)) {
  let depth = 0;
  let end = index + 1;
  for (let quote = ''; end < code.length; end++) {
    const c = code[end];
    if (quote) { if (c === '\\') end++; else if (c === quote) quote = ''; }
    else if (c === "'" || c === '`') quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) break;
  }
  const first = code.slice(index, end).replace(/,\s*\{[\s\S]*$/, '');
  for (const [, before, text] of first.matchAll(/([=!]==\s*|\?\?\s*|\[\s*)?'((?:[^'\\]|\\.)+)'/g)) if (!before && /[A-Za-z]{2}/.test(text) && /^[A-Z0-9{]/.test(text)) used.add(text);
}

const problems = [
  ...[...used].filter((s) => !km.has(s)).map((s) => `No Khmer translation: ${s}`),
  ...[...km.keys()].filter((s) => !code.includes(`'${s}'`) && !server.includes(`'${s}'`)).map((s) => `Unused translation: ${s}`),
  ...[...km].filter(([en, k]) => vars(en) !== vars(k)).map(([en]) => `Different {placeholders}: ${en}`),
];
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Translations OK: ${km.size} texts`);
