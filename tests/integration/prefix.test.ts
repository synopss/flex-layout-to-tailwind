import { expect, test } from 'vitest';
import { expectRejectedMigration, project } from './project';

test.for([
  {
    major: 3,
    styles: '',
    config:
      "throw Error('must never execute'); module.exports = { content:['./src/**/*'], 'prefix': /* literal */ 'tw-' };",
    extension: 'cjs',
  },
  { major: 3, styles: '', config: 'export default { ["prefix"]: `tw-` as const } satisfies Config;', extension: 'ts' },
  {
    major: 3,
    styles: '@config "../tailwind.config.cjs";',
    config: "const key = 'prefix'; module.exports = { [key]: 'other-', prefix: 'tw-' };",
    extension: 'cjs',
  },
  { major: 4, styles: '@import "tailwindcss" prefix(tw);', config: '', extension: 'cjs' },
  { major: 4, styles: '@import "tailwindcss" theme(prefix(tw));', config: '', extension: 'cjs' },
  {
    major: 4,
    styles: '@import "tailwindcss";\n@import "tailwindcss/theme.css" theme(prefix(tw));',
    config: '',
    extension: 'cjs',
  },
  {
    major: 4,
    styles:
      '@import "tailwindcss/theme.css" layer(theme) prefix(tw);\n@import "tailwindcss/utilities.css" layer(utilities);',
    config: '',
    extension: 'cjs',
  },
  { major: 4, styles: '@import "tailwindcss";\n@theme prefix(tw) {}', config: '', extension: 'cjs' },
  { major: 4, styles: '@import "tailwindcss";\n@layer theme { @theme prefix(tw) {} }', config: '', extension: 'cjs' },
  { major: 4, styles: '@layer base { @import "tailwindcss" prefix(tw); }', config: '', extension: 'cjs' },
])('uses a static Tailwind $major prefix without evaluating config', ({ major, styles, config, extension }, t) => {
  const file = 'tailwind.config.' + extension;
  const html =
    '<div class="card" fxLayout.xs="column" fxLayout="row"><i fxFlexOrder.xs="-2"></i></div><p [fxFlex]="size"></p>';
  const { read, migrate } = project(t, {
    'package.json': JSON.stringify({ dependencies: { tailwindcss: `^${major}.0.0`, '@angular/flex-layout': '15' } }),
    'src/card.html': html,
    'src/styles.css': styles,
    ...(config ? { [file]: config } : {}),
  });
  const preview = JSON.parse(migrate('.', 0, '--dry-run', '--json'));
  expect(read('src/card.html')).toBe(html);
  const report = JSON.parse(migrate('.', 0, '--skip-install', '--json'));
  expect(report.changes).toEqual(preview.changes);
  expect(report.warnings.join(' ')).toContain('[fxFlex]');
  expect(JSON.parse(read('package.json')).dependencies['@angular/flex-layout']).toBe('15');
  if (config) expect(read(file)).toBe(config);
  if (styles) expect(read('src/styles.css')).toContain(styles.split('\n')[0]);
  expect(read('src/card.html')).toBe(
    major === 3
      ? '<div class="card tw-flex tw-flex-row xs:tw-flex xs:tw-flex-col"><i class="xs:-tw-order-2"></i></div><p [fxFlex]="size"></p>'
      : '<div class="card tw:flex tw:flex-row tw:xs:flex tw:xs:flex-col"><i class="tw:xs:-order-2"></i></div><p [fxFlex]="size"></p>',
  );
  expect(JSON.parse(migrate('.', 0, '--json')).changes).toEqual([]);
});

test('checks only the exported config when an unrelated object also has a prefix', t => {
  const { read, migrate } = project(t, {
    'package.json': '{"dependencies":{"tailwindcss":"^3.4.0"}}',
    'tailwind.config.ts':
      "const plugin = {prefix:'btn-'}; const config: Config = {plugins:[plugin]}; export default config;",
    'src/card.html': '<p fxLayout="row"></p>',
  });
  migrate('.', 0, '--skip-install');
  expect(read('src/card.html')).toBe('<p class="flex flex-row"></p>');
});

test('ignores plugin options, strings and comments when detecting a project prefix', t => {
  const { read, migrate } = project(t, {
    'package.json': '{"dependencies":{"tailwindcss":"^3.4.0"}}',
    'tailwind.config.js': `const options = { prefix: 'other-' };
      const more = ['src/**/*.ts'];
      options[key] = 'ignored';
      options.prefix = 'btn-';
      options['prefix'] = 'other-';
      Object.assign(options, {prefix: 'ignored-'});
      delete options.prefix;
      module.exports = {
        content: ['https://example.test', './src/**/*', ...more],
        plugins: [plugin({prefix: 'btn-'}, ...settings)],
        // prefix: 'disabled-',
        prefix: ''
      };
      module.exports['plugins'] = [];
      const read = module.exports[key];
      Reflect.set(module.exports, 'theme', {});
      Object.defineProperty(module.exports, 'plugins', {value: [], configurable: true});
      Reflect.deleteProperty(module.exports, 'plugins');
      delete module.exports['plugins'];`,
    'src/card.html': '<p fxLayout="row"></p>',
  });
  migrate('.', 0, '--skip-install');
  expect(read('src/card.html')).toBe('<p class="flex flex-row"></p>');
});

test.for([
  { major: 4, styles: '@import "tailwindcss" prefix(Tw);', config: '' },
  {
    major: 4,
    styles: '@import "tailwindcss" prefix(tw); @import "tailwindcss/theme.css" theme(prefix(ui));',
    config: '',
  },
  { major: 4, styles: '@import "tailwindcss" prefix(tw); @theme prefix(ui) {}', config: '' },
  { major: 4, styles: '@import "tailwindcss/theme.css"; @import "tailwindcss/utilities.css" prefix(tw);', config: '' },
  { major: 4, styles: '@import "tailwindcss" prefix(tw);', config: "module.exports = { prefix: 'other-' };" },
  { major: 4, styles: '@import "tailwindcss";', config: "module.exports = { prefix: 'tw-' };" },
  { major: 4, styles: '@import "tailwindcss";', config: "const prefix = 'tw'; module.exports = {prefix, theme:{}};" },
  { major: 3, styles: '@import "tailwindcss" prefix(tw);', config: '' },
  { major: 3, styles: '', config: "module.exports = {content:['./src/**/*'], 'prefix': process.env.PREFIX};" },
  { major: 3, styles: '', config: "module.exports = { prefix: 'tw-' + suffix };" },
  { major: 3, styles: '', config: "module.exports = { prefix: 'tw-', ...overrides };" },
  { major: 3, styles: '', config: "const key = 'prefix'; module.exports = { [key]: 'tw-', content:['./src/**/*'] };" },
  { major: 3, styles: '', config: "module.exports = { prefix: 'tw-', [key]: 'other-' };" },
  { major: 3, styles: '', config: "const shared = { prefix: 'tw-' }; module.exports={ ...shared, theme:{} };" },
  { major: 3, styles: '', config: 'module.exports = {}; module.exports.prefix = getPrefix();' },
  { major: 3, styles: '', config: "module.exports = {}; module.exports.prefix ||= 'tw-';" },
  { major: 3, styles: '', config: "module.exports = {prefix:'tw-'}; module['exports'].prefix = 'ui-';" },
  { major: 3, styles: '', config: "module.exports = {}; module['exports']['prefix'] = 'ui-';" },
  { major: 3, styles: '', config: "module['exports'] = {}; const cfg = module.exports; cfg[key] = 'tw-';" },
  { major: 3, styles: '', config: "module.exports = {}\nconst config = module.exports\nconfig[key] = 'tw-';" },
  { major: 3, styles: '', config: "const cfg = {}; const alias = cfg; alias[key] = 'tw-'; export default cfg;" },
  {
    major: 3,
    styles: '',
    config: "const key = 'prefix'; module.exports = { content:['./src/**/*.html'] }; module.exports[key] = 'tw-';",
  },
  { major: 3, styles: '', config: "const config = {}; config[keys[0]] = 'tw-'; export default config;" },
  { major: 3, styles: '', config: "const config = {}; module.exports = config; config[key] ??= 'tw-';" },
  { major: 3, styles: '', config: "module.exports = { prefix: 'tw-', prefix: 'other-' };" },
  { major: 4, styles: '@import "tailwindcss" prefix(tw); @layer theme { @theme prefix(ui) {} }', config: '' },
  { major: 3, styles: '', config: "module.exports = {}; module.exports = {prefix:'tw-'};" },
  { major: 3, styles: '', config: "module.exports = {}; Object.assign(module.exports, {prefix:'tw-'});" },
  { major: 3, styles: '', config: "module.exports = {prefix:'tw-'}; delete module.exports.prefix;" },
  { major: 3, styles: '', config: "module.exports = {prefix:'tw-'}; delete (module.exports).prefix;" },
  { major: 3, styles: '', config: "const cfg = {prefix:'tw-'}; delete (cfg as any).prefix; export default cfg;" },
  { major: 3, styles: '', config: "const cfg = {}; (cfg as any)[key] = 'tw-'; export default cfg;" },
  {
    major: 3,
    styles: '',
    config: "const cfg = {}; const alias = (cfg as any); alias.prefix = 'tw-'; export default cfg;",
  },
  { major: 3, styles: '', config: "module.exports = {}; (module.exports)['prefix'] = 'tw-';" },
  { major: 3, styles: '', config: "module.exports = {}; Reflect.set(module.exports, key, 'tw-');" },
  { major: 3, styles: '', config: "const cfg = {}; Reflect.set((cfg as any), 'prefix', 'tw-'); export default cfg;" },
  { major: 3, styles: '', config: "const cfg = {prefix:'tw-'}; delete (cfg?.prefix); export default cfg;" },
  {
    major: 3,
    styles: '',
    config: "const cfg = {prefix:'tw-'}; const other = cfg; delete other[key]; export default cfg;",
  },
  {
    major: 3,
    styles: '',
    config: "module.exports = {prefix:'tw-'}; Reflect.deleteProperty(module.exports, 'prefix');",
  },
  {
    major: 3,
    styles: '',
    config: "const cfg = {}; Object.defineProperty(cfg, 'prefix', {value:'tw-'}); export default cfg;",
  },
])('rejects unsafe Tailwind $major prefixes before writing ($config $styles)', ({ major, styles, config }, t) => {
  const files = {
    'package.json': JSON.stringify({ dependencies: { tailwindcss: `^${major}.0.0` } }),
    'src/card.html': '<div fxLayout="row" fxLayout.xs="column"></div>',
    'src/styles.css': styles,
    ...(config ? { [config.includes('export default') ? 'tailwind.config.ts' : 'tailwind.config.cjs']: config } : {}),
  };
  const exists = expectRejectedMigration(t, files, 'Unsupported Tailwind prefix');
  expect(exists('.postcssrc.json')).toBe(false);
  if (!config) expect(exists('tailwind.config.cjs')).toBe(false);
});
