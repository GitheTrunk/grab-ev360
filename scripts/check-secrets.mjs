import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
})
  .split('\0')
  .filter((file) => file && existsSync(file));

const patterns = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\bsk-ant-[\w-]{20,}/,
  /\bsb_secret_[\w-]{16,}/,
  /\bgh[pousr]_[\w]{30,}/,
  /\bgithub_pat_[\w]{60,}/,
  /\bpostgres(?:ql)?:\/\/[^\s:/]+:[^\s/@]+@/,
  /\beyJ[\w-]{10,}\.[\w-]{15,}\.[\w-]{20,}/,
  /(?:VITE_|EXPO_PUBLIC_)\w*(?:SERVICE_ROLE|SECRET_KEY|DATABASE_URL|PRIVATE_KEY)/,
];

const hits = [];
for (const file of files) {
  if (/(^|\/)\.env(?:\..+)?$/.test(file) && !file.endsWith('.example')) {
    hits.push(file);
    continue;
  }
  if (!/\.(?:[mc]?[jt]sx?|sql|json|ya?ml|toml|md|example|sh|ps1|pem)$/.test(file)) continue;
  const content = readFileSync(file, 'utf8');
  if (patterns.some((pattern) => pattern.test(content))) hits.push(file);
}
if (hits.length) {
  console.error('Review possible secrets in', hits);
  process.exitCode = 1;
} else {
  console.log('No matching credential patterns in the current project files.');
}
