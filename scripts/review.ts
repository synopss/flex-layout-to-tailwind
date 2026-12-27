import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { FLEX_LAYOUT_ATTRIBUTES } from '../src/util/flex-layout';

const errors: string[] = [];
const read = (file: string) => readFileSync(file, 'utf8');
const readme = read('README.md');
for (const name of FLEX_LAYOUT_ATTRIBUTES) {
  if (!readme.includes(name)) errors.push(`Missing README support entry: ${name}`);
}

const markdown = (dir: string) =>
  readdirSync(dir)
    .filter(name => name.endsWith('.md'))
    .map(name => join(dir, name));
const skills = readdirSync('.agents/skills').map(name => join('.agents/skills', name, 'SKILL.md'));
const documents = [...markdown('.'), ...markdown('docs'), ...skills];
for (const file of documents) {
  for (const [, target] of read(file).matchAll(/\]\(([^)]+)\)/g)) {
    if (/^(?:[a-z]+:|#|\/)/i.test(target)) continue;
    if (!existsSync(resolve(dirname(file), target.split('#')[0]))) errors.push(`${file}: missing ${target}`);
  }
}

// Exercise npm's actual inclusion rules without creating or publishing a tarball.
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run with npm run review.');
const packed = execFileSync(process.execPath, [npm, 'pack', '--dry-run', '--json', '--ignore-scripts'], {
  encoding: 'utf8',
});
const [{ files, size }]: { files: { path: string }[]; size: number }[] = JSON.parse(packed);
const names = files.map(file => file.path);
const requiredFiles = [
  'dist/main.js',
  'dist/converter/transform.js',
  'stubs/config.js',
  'stubs/tailwind.config.js',
  'stubs/tailwind.config.cjs',
  'stubs/tailwind.config.ts',
];
for (const expected of requiredFiles) {
  if (!names.includes(expected)) errors.push(`Missing package file: ${expected}`);
}
for (const name of names) {
  if (/^(tests|\.agents)\/|\.(spec|test)\./.test(name)) errors.push(`Unexpected package file: ${name}`);
}
console.log(`Package: ${names.length} files, ${size} bytes compressed.`);
if (errors.length) throw new Error(errors.join('\n'));
console.log('Documentation and package checks passed.');
