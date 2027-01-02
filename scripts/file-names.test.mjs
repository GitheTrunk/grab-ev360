// Windows and Mac see Rows.tsx and rows.ts as one name, so an import can open the wrong file there. Linux does not show the mistake.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';

const SKIP = new Set(['node_modules', 'dist', '.expo', '.turbo', 'test-results', 'playwright-report']);

function* folders(path) {
  const entries = readdirSync(path, { withFileTypes: true }).filter((x) => !SKIP.has(x.name));
  yield [path, entries];
  for (const x of entries) if (x.isDirectory()) yield* folders(path + '/' + x.name);
}

test('no two files in a folder have the same name on Windows', () => {
  const same = [];
  for (const root of ['apps', 'packages', 'scripts', 'supabase']) {
    for (const [path, entries] of folders(root)) {
      const seen = new Map();
      for (const { name } of entries) {
        // An import leaves out the ending, so the ending does not make two names different.
        const key = name.toLowerCase().replace(/\.(tsx?|m?js)$/, '');
        const other = seen.get(key);
        if (other && other !== name) same.push(`${path}: ${other} and ${name}`);
        seen.set(key, name);
      }
    }
  }
  assert.deepEqual(same, []);
});
