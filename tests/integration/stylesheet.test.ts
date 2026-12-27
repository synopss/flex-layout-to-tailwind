import { expect, test } from 'vitest';
import { expectRejectedMigration, project } from './project';

test.for([
  ['@media print { @import "tailwindcss"; }', 'Incomplete Tailwind setup'],
  ['@import "tailwindcss" print;', 'Incomplete Tailwind setup'],
  ['@import "tailwindcss/utilities.css" print; @import "tailwindcss";', 'Incomplete Tailwind setup'],
  ['@import "tailwindcss/theme.css" print; @import "tailwindcss";', 'Incomplete Tailwind setup'],
  ['@media print { @import "tailwindcss"; } @import "tailwindcss";', 'Incomplete Tailwind setup'],
  ['@media print { @theme { --color-foo: red; } } @layer x { @import "tailwindcss"; }', 'Incomplete Tailwind setup'],
  ['@theme { --color-foo: red; } @layer x { @import "tailwindcss/utilities.css"; }', 'Incomplete Tailwind setup'],
  ['@import "tailwindcss" supports(display:grid);', 'Incomplete Tailwind setup'],
  ['@import "tailwindcss/theme.css" layer(theme);', 'Incomplete Tailwind setup'],
  ['@import "tailwindcss" reference;', 'Incomplete Tailwind setup'],
  ['@import "tailwindcss" reference;\n@import "tailwindcss";', 'Unsupported Tailwind import order'],
  ['@reference "tailwindcss";\n@import "tailwindcss";', 'Unsupported Tailwind import order'],
  ['@reference "tailwindcss/theme.css";\n@import "tailwindcss";', 'Unsupported Tailwind import order'],
  ['@import "tailwindcss/theme.css"; @import "tailwindcss/utilities.css" reference;', 'Incomplete Tailwind setup'],
  ['@import "tailwindcss/utilities.css" layer(utilities);', 'Incomplete Tailwind setup'],
  ['@import "tailwindcss/preflight.css" layer(base);', 'Incomplete Tailwind setup'],
  ['@import url("tailwindcss");', 'Incomplete Tailwind setup'],
  ['@import "tailwindcss";\n@config "../custom.cjs";', 'Unsupported @config'],
])('rejects unusable Tailwind 4 setups before writing %s', ([styles, error], t) => {
  const files = {
    'package.json': JSON.stringify({ dependencies: { tailwindcss: '^4.0.0' } }),
    'src/card.html': '<div fxLayout="row" fxLayout.xs="column"></div>',
    'src/styles.css': styles,
  };
  const exists = expectRejectedMigration(t, files, error);
  expect(exists('tailwind.config.cjs')).toBe(false);
});

test.for([
  ['@config "../custom.cjs";', 'Unsupported @config'],
  ['@layer base { @config "../custom.cjs"; }', 'Unsupported @config'],
  ['@config "../tailwind.config.js"; @layer base { @config "../tailwind.config.js"; }', 'Unsupported @config'],
  ['@media print { @tailwind utilities; }', 'Unsupported @tailwind utilities'],
  ['.admin { @tailwind utilities; }', 'Unsupported @tailwind utilities'],
])('rejects unsafe Tailwind 3 directives before writing %s', ([directives, error], t) => {
  const files = {
    'package.json': '{"dependencies":{"tailwindcss":"3.4.17","@angular/flex-layout":"15"}}',
    'src/card.html': '<div fxLayout="row"></div>',
    'src/styles.css':
      directives +
      ' @tailwind base; @tailwind components;' +
      (directives.includes('@tailwind utilities') ? '' : ' @tailwind utilities;'),
    'custom.cjs': "module.exports = { prefix: 'tw-', content: ['./src/**/*.html'] };",
  };
  const exists = expectRejectedMigration(t, files, error);
  expect(exists('tailwind.config.js')).toBe(false);
});

test.for([
  '@import "tailwindcss";\n@import "tailwindcss" reference;',
  '@import "tailwindcss";\n@import "tailwindcss/utilities.css" print;',
  '@import "tailwindcss";\n@media print { @theme { --color-foo: red; } }',
  '@import "tailwindcss";\n@reference "tailwindcss" prefix(tw);',
  '@import "tailwindcss/utilities.css" reference;\n@import "tailwindcss";',
])('accepts references and scoped imports that leave global utilities intact %s', (styles, t) => {
  const { read, migrate } = project(t, {
    'package.json': '{"dependencies":{"tailwindcss":"^4.0.0"}}',
    'src/card.html': '<div fxLayout="row"></div>',
    'src/styles.css': styles,
  });
  migrate('.', 0, '--skip-install');
  const after = read('src/styles.css');
  expect(after).toContain('@config "../tailwind.config.cjs";');
  expect(after.replace(/@config "[^"]+";\n+/, '').trimEnd()).toBe(styles);
  expect(read('src/card.html')).toBe('<div class="flex flex-row"></div>');
});

test('accepts split theme and utilities imports with the selected config', t => {
  const styles =
    '@import "tailwindcss/theme.css" layer(theme);\n@import "tailwindcss/utilities.css" layer(utilities);\n@config "../tailwind.config.cjs";';
  const { read, migrate } = project(t, {
    'package.json': JSON.stringify({ dependencies: { tailwindcss: '^4.0.0' } }),
    'src/card.html': '<div fxLayout="row"></div>',
    'src/styles.css': styles,
  });
  migrate('.', 0, '--skip-install');
  expect(read('src/styles.css')).toBe(styles);
  expect(read('src/card.html')).toBe('<div class="flex flex-row"></div>');
});

test('preserves active Tailwind 4 imports and appends the config after the last import', t => {
  const styles = '@import "tailwindcss" source(none);\n@import "./theme.css";\n/* @config "../unused.js"; */';
  const { read, migrate } = project(t, {
    'package.json': '{"dependencies":{"tailwindcss":"^4.0.0"}}',
    'src/styles.css': styles,
  });
  migrate('.', 0, '--skip-install');
  expect(read('src/styles.css')).toBe(styles.replace('\n/*', '\n@config "../tailwind.config.cjs";\n\n/*'));
  expect(JSON.parse(migrate('.', 0, '--json')).changes).toEqual([]);
});

test('keeps charset, imports and comments before generating live Tailwind 3 layers', t => {
  const header = '\uFEFF@charset "UTF-8";\r\n@import url("data:text/css,body%7Bcolor%3Ared%7D");';
  const disabled = '/*\r\n@tailwind base;\r\n@tailwind components;\r\n@tailwind utilities;\r\n*/';
  const { read, migrate } = project(t, {
    'package.json': '{"dependencies":{"tailwindcss":"^3.0.0"}}',
    'src/styles.css': header + '\r\n' + disabled,
  });
  migrate('.', 0, '--skip-install');
  expect(read('src/styles.css')).toBe(
    header + '\r\n@tailwind base;\r\n@tailwind components;\r\n@tailwind utilities;\r\n\r\n' + disabled,
  );
  expect(JSON.parse(migrate('.', 0, '--json')).changes).toEqual([]);
});

test.for([
  ['scss', '$accent: red;\n@use "sass:map";\nbody { color: $accent; }'],
  ['sass', '@use "sass:map"\nbody\n  color: red\n'],
  ['less', '@accent: red;\nbody { color: @accent; }'],
])('keeps styles.%s intact when planning Tailwind 3', ([extension, styles], t) => {
  const file = `src/styles.${extension}`;
  const { read, migrate } = project(t, {
    'package.json': '{}',
    [file]: styles,
  });
  const result = JSON.parse(migrate('.', 0, '--skip-install', '--json'));
  expect(result.warnings.join(' ')).toContain('configure Tailwind 3 in a separate global CSS file');
  expect(read(file)).toBe(styles);
});

test('preserves explicit CSS screens when generating prefixed Tailwind 4 variants', t => {
  const styles =
    '@import "tailwindcss" prefix(tw);\n@theme { --breakpoint-sm: 730px; }\n@custom-variant md (@media print);';
  const { read, migrate } = project(t, {
    'package.json': '{"dependencies":{"tailwindcss":"^4.0.0"}}',
    'src/card.html': '<div fxHide.lg></div>',
    'src/styles.css': styles,
  });
  const result = migrate('.', 0, '--skip-install');
  expect(result).toContain('custom sm breakpoint');
  expect(result).toContain('custom md breakpoint');
  const after = read('src/styles.css');
  expect(after).toContain('@theme { --breakpoint-sm: 730px; }');
  expect(after).not.toContain('@custom-variant sm');
  expect(after.match(/@custom-variant md/g)).toHaveLength(1);
  expect(after).toContain('@custom-variant lg (@media screen and (min-width: 1280px) and (max-width: 1919.98px));');
  expect(JSON.parse(migrate('.', 0, '--json')).changes).toEqual([]);
});
