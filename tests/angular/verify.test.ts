import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import compiler from '@angular/compiler-cli/package.json';
import tailwind from '@tailwindcss/postcss';
import postcss from 'postcss';
import { expect, test, type TestContext } from 'vitest';

function createProject(t: TestContext) {
  // Keep the copy below this package so TypeScript resolves the fixture's Angular dependencies.
  const project = mkdtempSync(join(import.meta.dirname, '.migration-'));
  t.onTestFinished(() => rmSync(project, { recursive: true, force: true }));
  const src = join(project, 'src');
  return { project, src };
}

function migrate(project: string) {
  const cli = resolve(import.meta.dirname, '../../dist/main.js');
  execFileSync(process.execPath, [cli, '--input', project, '--skip-install'], {
    cwd: project,
    stdio: 'inherit',
    timeout: 30000,
  });
}

function compileStyles(project: string, from: string) {
  const plugin = tailwind({ base: project, optimize: false });
  return postcss([plugin]).process(readFileSync(from, 'utf8'), { from });
}

test.for([
  { stylesheet: '@import "tailwindcss";\n@import "tailwindcss" reference;', prefix: '' },
  { stylesheet: '@import "tailwindcss" theme(prefix(tw));', prefix: 'tw' },
  { stylesheet: '@import "tailwindcss" prefix(tw);', prefix: 'tw' },
  { stylesheet: '@import "tailwindcss" prefix(tw); .card { @apply tw:max-sm:hidden; }', prefix: 'tw' },
  { stylesheet: '@import "tailwindcss" prefix(tw); @source inline("tw:sm:hidden")', prefix: 'tw' },
  { stylesheet: '@layer base { @import "tailwindcss" prefix(tw); }', prefix: 'tw' },
  { stylesheet: '@import "tailwindcss";\n@import "tailwindcss/theme.css" theme(prefix(tw));', prefix: 'tw' },
])('resolves gap spacing and screen ranges for $stylesheet', { timeout: 30_000 }, async ({ stylesheet, prefix }, t) => {
  const { project, src } = createProject(t);
  mkdirSync(src);
  const from = join(src, 'styles.css');
  const template = join(src, 'card.html');
  writeFileSync(join(project, 'package.json'), '{"dependencies":{"tailwindcss":"^4.0.0"}}');
  writeFileSync(
    template,
    '<div fxLayout="row" fxLayoutGap="8px"><i fxHide.sm fxHide.md>A</i><i fxHide.lg fxHide.xl fxHide.print>B</i></div>',
  );
  writeFileSync(from, stylesheet);

  migrate(project);

  const token = prefix ? prefix + ':gap-2' : 'gap-2';
  expect(readFileSync(template, 'utf8')).toContain(token);
  const { css } = await compileStyles(project, from);
  for (const [min, max] of [
    [600, 959.98],
    [960, 1279.98],
    [1280, 1919.98],
    [1920, 4999.98],
  ]) {
    expect(css).toContain(`@media screen and (min-width: ${min}px) and (max-width: ${max}px)`);
  }
  expect(css).toContain('@media print');
  if (prefix) {
    expect(css).toContain('.tw\\:gap-2');
    expect(css).toContain('gap: calc(var(--tw-spacing) * 2)');
    expect(css).toContain('--tw-spacing: 0.25rem');
    return;
  }
  // The selector alone is insufficient if --spacing is neither defined nor backed by a fallback.
  expect(css).toMatch(/\.gap-2\s*\{\s*gap: calc\(var\(--spacing(?:, 0\.25rem)?\) \* 2\)/);
  expect(css).toMatch(/--spacing: 0\.25rem|var\(--spacing, 0\.25rem\)/);
});

function compileComponent(project: string) {
  const ngc = resolve(import.meta.dirname, 'node_modules/@angular/compiler-cli', compiler.bin.ngc);
  execFileSync(process.execPath, [ngc, '-p', 'src/tsconfig.json'], {
    cwd: project,
    stdio: 'inherit',
    timeout: 60_000,
  });
}

function expectMigratedTemplate(html: string) {
  expect(html).toContain('@let message = "<i fxHide>example</i>";');
  expect(html).not.toMatch(/\bfxLayout\b/i);
  expect(html).not.toMatch(/\b(?:fxFlex|fxGrow|fxShrink|gd[A-Z]\w*)\b/);
  expect(html).toContain('[style.--fltt-grow]');
  expect(html).toContain('[class.hidden]');
  expect(html).toContain('[title]="label"');
  expect(html).toContain('{{ label }}');
  const classes = html.match(/class="([^"]+)"/)?.[1]?.split(/\s+/);
  expect(classes?.sort()).toEqual(['card', 'flex', 'flex-row', 'xs:flex', 'xs:flex-col']);
}

test('builds a migrated Angular 20 component and Tailwind 4 styles', { timeout: 120_000 }, async t => {
  const { project, src } = createProject(t);
  cpSync(join(import.meta.dirname, 'fixture'), src, { recursive: true });
  writeFileSync(join(project, 'package.json'), JSON.stringify({ dependencies: { '@angular/core': '^20.0.0' } }));
  const importedStyle = 'url("data:text/css,.probe%7Bcolor%3Ared%7D")';
  const preamble = `@charset "UTF-8";\n@import ${importedStyle};`;
  const comment = '/*\n@import "tailwindcss";\n@config "../disabled.js";\n@tailwind base;\n*/';
  writeFileSync(join(src, 'styles.css'), `${preamble}\n${comment}\nbody { color: black; }`);

  compileComponent(project);
  migrate(project);
  expectMigratedTemplate(readFileSync(join(src, 'card.html'), 'utf8'));

  // Check that no migrated binding still requires a Flex-Layout owner.
  const component = join(src, 'card.ts');
  writeFileSync(
    component,
    readFileSync(component, 'utf8').replace('imports: [FlexItem, Grid, Visibility]', 'imports: []'),
  );
  compileComponent(project);

  const read = (file: string) => readFileSync(join(project, file), 'utf8');
  expect(JSON.parse(read('package.json')).devDependencies.tailwindcss).toMatch(/^\^4\./);
  expect(JSON.parse(read('.postcssrc.json')).plugins).toEqual({ '@tailwindcss/postcss': {} });
  const stylesheet = read('src/styles.css');
  expect(stylesheet.startsWith(preamble)).toBe(true);
  expect(stylesheet).toContain(comment);
  const { css, root } = await compileStyles(project, join(src, 'styles.css'));
  // Browsers discard @imports emitted after generated style rules.
  const firstRule = root.nodes.find(
    node => node.type !== 'comment' && !(node.type === 'atrule' && node.name === 'charset'),
  );
  expect(firstRule).toMatchObject({ type: 'atrule', name: 'import', params: importedStyle });
  expect(css).toContain('.flex-row');
  expect(css).toContain('.xs\\:flex-col');
  expect(css).toContain('screen and (min-width: 0px) and (max-width: 599.98px)');
  expect(css).toContain('.xs\\:flex-nowrap');
  expect(css).toContain('.min-w-\\[100px\\]');
  expect(css).toContain('.max-w-\\[300px\\]');
  expect(css).toContain('display: revert');
  expect(css).toContain('margin-right: 10%');
  expect(css).toContain('column-gap: 10%');
  expect(css).toContain('flex-grow: var(--fltt-grow)');
  expect(css).toContain('flex-shrink: var(--fltt-shrink)');
  expect(css).toContain('display: inline-grid');
  expect(css).toMatch(/grid-template-areas: ['"]hero hero['"] ['"]body rail['"]/);
  expect(css).toContain('grid-auto-flow: column dense');
  expect(css).toContain('align-content: space-between');
  expect(css).toContain('justify-items: start');
  expect(css).toContain('grid-area: hero');
  expect(css).toContain('align-self: end');
  expect(css).toMatch(/grid-column: 1\s*\/\s*3/);
  expect(css).toContain('grid-row: span 2');
  expect(css).toContain('@media print');
  expect(css).toContain('display: none !important');
  // A broad gt-xs rule emitted after md would override the explicit row.
  expect(css).toContain('.sm\\:flex-col');
  expect(css).toContain('.md\\:flex-row');
  expect(css).toContain('.lg\\:flex-col');
  expect(css).not.toContain('.gt-xs\\:flex-col');
  expect(css).toContain('color: black');
});
