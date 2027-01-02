// Turns knowledge/*.md into packages/shared/src/guides.ts, so the API and the website need no files at run time. Run: pnpm knowledge
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = new URL('../../../knowledge/', import.meta.url);
const out = new URL('../src/guides.ts', import.meta.url);
// The order in the Help Center.
const ORDER = [
  'trialweek',
  'chargeplace',
  'chargesafe',
  'danger',
  'swap',
  'battery',
  'fuelprice',
  'market',
  'register',
];

function read(file) {
  const fail = (why) => {
    throw new Error(`knowledge/${file}: ${why}`);
  };
  const [, head, body] =
    readFileSync(new URL(file, dir), 'utf8')
      .replace(/\r/g, '')
      .normalize('NFC')
      .match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? fail('needs a head between two --- lines');
  const rows = head.split('\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]);
  const one = (k) => rows.find((r) => r[0] === k)?.[1] || fail(`needs ${k}`);
  const words = (k) =>
    one(k)
      .split(',')
      .map((w) => w.trim())
      .filter(Boolean);
  const sources = rows
    .filter((r) => r[0] === 'source')
    .map(([, v]) => {
      const [name, date = '', url = ''] = v.split('|').map((x) => x.trim());
      return { name, date, url };
    });
  if (!sources.length || sources.some((s) => !s.name)) fail('needs a source');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(one('checked'))) fail('checked must be YYYY-MM-DD');
  const part = (lang) => {
    const m =
      body.match(new RegExp(`^# ${lang}: (.+)\\nshort: (.+)\\n((?:- .+\\n?)+)`, 'm')) ??
      fail(`needs "# ${lang}: title", "short:" and a list`);
    return {
      title: m[1].trim(),
      short: m[2].trim(),
      points: m[3]
        .trim()
        .split('\n')
        .map((l) => l.slice(2).trim()),
    };
  };
  const g = {
    id: one('id'),
    checked: one('checked'),
    urgent: rows.some((r) => r[0] === 'urgent' && r[1] === 'yes'),
    sources,
    words: { en: words('words_en'), km: words('words_km') },
    en: part('en'),
    km: part('km'),
  };
  if (`${g.id}.md` !== file) fail('the id must be the file name');
  if (g.en.points.length !== g.km.points.length) fail('English and Khmer lists differ in length');
  return g;
}

export function make() {
  const at = (g) => (ORDER.includes(g.id) ? ORDER.indexOf(g.id) : ORDER.length);
  const guides = readdirSync(dir)
    .filter((f) => f.endsWith('.md') && f !== 'README.md')
    .sort()
    .map(read)
    .sort((a, b) => at(a) - at(b));
  return `// Made from knowledge/*.md by \`pnpm knowledge\`. Do not edit: change the files there.
export interface Source { name: string; date: string; url: string } // date: YYYY, YYYY-MM, YYYY-MM-DD or empty when the page has none
interface Text { title: string; short: string; points: string[] }
export interface Guide { id: string; checked: string; urgent: boolean; sources: Source[]; words: { en: string[]; km: string[] }; en: Text; km: Text }

export const GUIDES: Guide[] = ${JSON.stringify(guides, null, 2)};
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(out, make());
  console.log('Wrote packages/shared/src/guides.ts');
}
