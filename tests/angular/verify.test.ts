import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import compiler from '@angular/compiler-cli/package.json';
import tailwind from '@tailwindcss/postcss';
import postcss from 'postcss';
import { expect, test } from 'vitest';

test('builds a migrated Angular 20 component and Tailwind 4 styles', { timeout: 120_000 }, async t => {
  // Keep the copy below this package so TypeScript resolves the fixture's Angular dependencies.
  const project = mkdtempSync(join(import.meta.dirname, '.migration-'));
  t.onTestFinished(() => rmSync(project, { recursive: true, force: true }));
  const src = join(project, 'src');
  cpSync(join(import.meta.dirname, 'fixture'), src, { recursive: true });
  writeFileSync(join(project, 'package.json'), JSON.stringify({ dependencies: { '@angular/core': '^20.0.0' } }));
  writeFileSync(join(src, 'styles.css'), 'body { color: black; }');
  const cli = resolve(import.meta.dirname, '../../dist/main.js');
  execFileSync(process.execPath, [cli, '--input', project, '--skip-install'], {
    cwd: project,
    stdio: 'inherit',
    timeout: 30000,
  });

  const html = readFileSync(join(src, 'card.html'), 'utf8');
  expect(html).toContain('@let message = "<i fxHide>example</i>";');
  expect(html).not.toMatch(/\bfxLayout\b/i);
  expect(html).toContain('[title]="label"');
  expect(html).toContain('{{ label }}');
  const classes = html.match(/class="([^"]+)"/)?.[1]?.split(/\s+/);
  expect(classes?.sort()).toEqual(['card', 'flex', 'flex-row', 'xs:flex', 'xs:flex-col']);

  const ngc = resolve(import.meta.dirname, 'node_modules/@angular/compiler-cli', compiler.bin.ngc);
  execFileSync(process.execPath, [ngc, '-p', 'src/tsconfig.json'], { cwd: project, stdio: 'inherit', timeout: 60_000 });
  const read = (file: string) => readFileSync(join(project, file), 'utf8');
  expect(JSON.parse(read('package.json')).devDependencies.tailwindcss).toMatch(/^\^4\./);
  expect(JSON.parse(read('.postcssrc.json')).plugins).toEqual({ '@tailwindcss/postcss': {} });
  const { css } = await postcss([tailwind({ base: project, optimize: false })]).process(read('src/styles.css'), {
    from: join(src, 'styles.css'),
  });
  expect(css).toContain('.flex-row');
  expect(css).toContain('.xs\\:flex-col');
  expect(css).toContain('599px');
  // A broad gt-xs rule emitted after md would override the explicit row.
  expect(css).toContain('.sm\\:flex-col');
  expect(css).toContain('.md\\:flex-row');
  expect(css).toContain('.lg\\:flex-col');
  expect(css).not.toContain('.gt-xs\\:flex-col');
  expect(css).toContain('color: black');
});
