import { spawnSync } from 'node:child_process';
import { existsSync, symlinkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, matchesGlob } from 'node:path';
import { expect, test, type TestContext } from 'vitest';

const cli = join(__dirname, '../../dist/main.js');
const offlineNpm = join(__dirname, 'offline-npm.cjs');

function project(t: TestContext, files: Record<string, string>) {
  const cwd = mkdtempSync(join(tmpdir(), 'fltt project-'));
  t.onTestFinished(() => rmSync(cwd, { recursive: true, force: true }));
  for (const [file, contents] of Object.entries(files)) {
    const path = join(cwd, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  }
  return {
    cwd,
    exists: (file: string) => existsSync(join(cwd, file)),
    read: (file: string) => readFileSync(join(cwd, file), 'utf8'),
    migrate(target = '.', expectedStatus = 0, ...flags: string[]) {
      const args = ['--require', offlineNpm, cli, '--input', join(cwd, target), ...flags];
      const result = spawnSync(process.execPath, args, {
        cwd,
        input: '',
        encoding: 'utf8',
        timeout: 15000,
        env: { ...process.env, npm_config_offline: 'true' },
      });
      if (result.error) throw result.error;
      const output = result.stdout + result.stderr;
      expect(result.status, output).toBe(expectedStatus);
      return output;
    },
  };
}

test('styles interactive reports per stream and keeps JSON, CI and redirected output plain', t => {
  const { cwd } = project(t, { 'card.html': '<div fxLayout="row"></div><span [fxFlex]="size"></span>' });
  // Simulate each terminal independently while capturing both streams in pipes.
  function run(file: string, stdoutTTY: boolean, stderrTTY: boolean, env: NodeJS.ProcessEnv = {}, ...flags: string[]) {
    const setup = `process.stdout.isTTY = ${stdoutTTY}; process.stderr.isTTY = ${stderrTTY}; require(process.argv[1])`;
    const result = spawnSync(process.execPath, ['-e', setup, cli, '--input', file, '--dry-run', ...flags], {
      cwd,
      encoding: 'utf8',
      env: {
        ...process.env,
        CI: undefined,
        NO_COLOR: undefined,
        FORCE_COLOR: '1',
        NODE_DISABLE_COLORS: undefined,
        ...env,
      },
    });
    expect(result.status, result.stderr).toBe(file === 'card.html' ? 0 : 1);
    return result;
  }

  const report = run('card.html', true, false);
  expect(report.stdout).toContain('\x1b[36mDry run:');
  expect(report.stdout).toContain('\x1b[1mcard.html');
  expect(report.stderr).toMatch(/^Review: card.html/);
  const redirected = run('card.html', false, true);
  expect(redirected.stdout).not.toContain('\x1b');
  expect(redirected.stderr).toContain('\x1b[33mReview:');
  expect(run('missing', true, true).stderr).toContain('\x1b[31mError:');
  for (const env of [{ CI: 'true' }, { NO_COLOR: '1', FORCE_COLOR: undefined }]) {
    const plain = run('card.html', true, true, env);
    expect(plain.stdout + plain.stderr).not.toContain('\x1b');
  }
  const json = run('card.html', true, true, {}, '--json');
  expect(JSON.parse(json.stdout).changes).toEqual(['card.html']);
  expect(json.stderr).toBe('');
  expect(JSON.parse(run('missing', true, true, {}, '--json').stdout).error).toMatch(/^.*does not exist/);
});

test('migrates responsive templates in one pass, preserves bindings and respects ignored files', t => {
  const ignored = '<p fxLayout="row">untouched</p>';
  const { read, migrate } = project(t, {
    'nx.json': '{}',
    '.gitignore': 'ignored/\n',
    'ignored/view.html': ignored,
    'src/app.htm': '<div fxLayout.xs="column"></div>',
    'src/app/card.html': '<div class="card" fxLayout.xs="column" fxLayout="row" [fxFlex]="size">{{ title }}</div>',
  });
  migrate();
  expect(read('src/app.htm')).toBe('<div class="xs:flex xs:flex-col"></div>');
  const card = read('src/app/card.html');
  expect(card).toBe('<div class="card flex flex-row xs:flex xs:flex-col" [fxFlex]="size">{{ title }}</div>');
  expect(read('ignored/view.html')).toBe(ignored);
  migrate();
  expect(read('src/app/card.html')).toBe(card);
  expect(read('src/app.htm')).toBe('<div class="xs:flex xs:flex-col"></div>');
});

test('sets up an Angular project and leaves templates, styles, manifest and config stable on rerun', t => {
  const { read, migrate } = project(t, {
    'package.json': JSON.stringify({
      dependencies: { '@angular/core': '15.2.0', '@angular/flex-layout': '15.0.0-beta.42' },
    }),
    'src/styles.css': 'body { margin: 0; }\n',
    'src/app.html': '<div fxLayout="column"></div>',
  });
  migrate();
  expect(read('installs.log')).toBe('npm install\n');
  const manifest = JSON.parse(read('package.json'));
  expect(manifest.dependencies).toEqual({ '@angular/core': '15.2.0' });
  expect(manifest.devDependencies).toEqual({ tailwindcss: '^3.4.17', postcss: '^8.5.35', autoprefixer: '^10.4.21' });
  expect(read('tailwind.config.js')).toContain("max: '599px'");
  expect(read('tailwind.config.js')).not.toContain('__CONFIG__');
  expect(read('src/app.html')).toBe('<div class="flex flex-col"></div>');
  expect(read('src/styles.css')).toBe(
    '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n\nbody { margin: 0; }\n',
  );
  const snapshot = () => ['package.json', 'tailwind.config.js', 'src/styles.css', 'src/app.html'].map(read);
  const first = snapshot();
  migrate();
  expect(snapshot()).toEqual(first);
  expect(read('installs.log')).toBe('npm install\n');
});

test('rejects a missing target with a useful diagnostic', t => {
  const { migrate } = project(t, {});
  expect(migrate('missing', 1)).toContain('does not exist');
});

test('includes every migrated HTML extension in generated Tailwind content', t => {
  const files = ['htm', 'html', 'HTM', 'HTML', 'HtM', 'hTmL'].map((ext, i) => `src/card${i}.${ext}`);
  const { read, migrate } = project(t, {
    'package.json': '{}',
    ...Object.fromEntries(files.map(file => [file, '<div fxLayout="row"></div>'])),
  });
  migrate('.', 0, '--skip-install');
  const glob = read('tailwind.config.js').match(/content: \['([^']+)'\]/)?.[1];
  expect(glob).toBeDefined();
  for (const file of files) {
    expect(read(file)).toBe('<div class="flex flex-row"></div>');
    expect(matchesGlob('./' + file, glob!)).toBe(true);
  }
  expect(matchesGlob('./src/app.ts', glob!)).toBe(true);
});

test('allows an explicit config format and keeps Flex-Layout for inline directives', t => {
  const { read, migrate, exists } = project(t, {
    'package.json': JSON.stringify({ dependencies: { '@angular/core': 'catalog:', '@angular/flex-layout': '15' } }),
    'src/card.ts': 'const template = \'<div fxLayoutAlign="center"></div>\';',
  });
  const result = migrate('.', 0, '--config-extension', 'ts', '--tailwind', '3', '--skip-install');
  expect(result).toContain('src/card.ts');
  expect(JSON.parse(read('package.json')).dependencies['@angular/flex-layout']).toBe('15');
  expect(read('tailwind.config.ts')).toContain('satisfies Config');
  expect(exists('tailwind.config.js')).toBe(false);
});

test('plans a migration without writing or installing, reports unresolved bindings and retains their library', t => {
  const pkg = JSON.stringify({
    dependencies: { '@angular/core': '^20.0.0', '@angular/flex-layout': '15.0.0-beta.42' },
  });
  const html = '<div fxLayout="row" [fxFlex]="privateValue"></div>';
  const { read, migrate, exists } = project(t, {
    'package.json': pkg,
    'src/card.html': html,
    'src/app.ts': "import {FlexLayoutModule} from '@angular/flex-layout';",
    'src/styles.css': '',
    'pnpm-lock.yaml': '',
  });
  const preview = JSON.parse(migrate('.', 0, '--dry-run', '--json'));
  expect(preview.dryRun).toBe(true);
  expect(preview.install).toBe('pnpm install');
  expect(preview.changes).toContain('src/card.html');
  expect(preview.warnings.join(' ')).toContain('[fxFlex]');
  expect(preview.warnings.join(' ')).toContain('src/app.ts');
  expect(JSON.stringify(preview)).not.toContain('privateValue');
  expect(read('package.json')).toBe(pkg);
  expect(read('src/card.html')).toBe(html);
  expect(read('src/styles.css')).toBe('');
  for (const file of ['installs.log', '.postcssrc.json', 'tailwind.config.cjs']) expect(exists(file)).toBe(false);
  const applied = JSON.parse(migrate('.', 0, '--skip-install', '--json'));
  expect(applied.changes).toEqual(preview.changes);
  expect(applied.install).toBeNull();
  expect(JSON.parse(read('package.json')).dependencies['@angular/flex-layout']).toBe('15.0.0-beta.42');
  expect(read('src/card.html')).toBe('<div class="flex flex-row" [fxFlex]="privateValue"></div>');
  expect(JSON.parse(migrate('.', 0, '--json')).changes).toEqual([]);
  expect(exists('installs.log')).toBe(false);
});

test('accepts a single template and skips links and generated files when walking a folder', t => {
  const template = '<div fxLayout="column"></div>';
  const { cwd, migrate, read } = project(t, {
    'a.html': template,
    'b.htm': template,
    'dist/index.html': template,
    'node_modules/foo/a.html': template,
  });
  symlinkSync(join(cwd, 'dist'), join(cwd, 'linked'), 'junction');
  migrate('a.html');
  expect(read('a.html')).toBe('<div class="flex flex-col"></div>');
  expect(read('b.htm')).toBe(template);
  const report = JSON.parse(migrate('.', 0, '--templates-only', '--json'));
  expect(report.changes).toEqual(['b.htm']);
  expect(read('dist/index.html')).toBe(template);
  expect(read('node_modules/foo/a.html')).toBe(template);
  expect(migrate('linked', 1)).toContain('directory');
});

test('rolls back planned edits on package manager failure', t => {
  const { read, exists, migrate } = project(t, {
    'package.json': '{}',
    'src/app.html': '<p fxShow></p>',
    'fail-install': '',
  });
  expect(migrate('.', 1)).toContain('Rolled back');
  expect(read('src/app.html')).toBe('<p fxShow></p>');
  expect(read('package.json')).toBe('{}');
  expect(exists('src/styles.css')).toBe(false);
  expect(exists('tailwind.config.js')).toBe(false);
});

test('does not replace existing configuration or silently change an existing Tailwind major', t => {
  const pkg = JSON.stringify({ dependencies: { tailwindcss: '3.4.18', '@angular/core': '20.2.0' } });
  const { read, migrate } = project(t, {
    'package.json': pkg,
    'tailwind.config.ts': 'export default {}',
    'src/app.html': '<div fxShow></div>',
  });
  expect(migrate('.', 1, '--tailwind', '4')).toContain('conflicting');
  expect(read('package.json')).toBe(pkg);
  expect(read('src/app.html')).toBe('<div fxShow></div>');
  migrate('.', 0, '--skip-install');
  expect(JSON.parse(read('package.json')).dependencies.tailwindcss).toBe('3.4.18');
  expect(read('tailwind.config.ts')).toBe('export default {}');
});

test.for(['^3.4.0 || ^4.0.0', '>=3.4', '>=4.0.0 <6.0.0', '3.4.17 || 4.0.0-beta.1'])(
  'rejects ambiguous Tailwind range %s',
  (tailwindcss, t) => {
    const files = {
      'package.json': JSON.stringify({ dependencies: { tailwindcss, '@angular/flex-layout': '15' } }),
      'src/card.html': '<div fxLayout="row"></div>',
    };
    const { exists, read, migrate } = project(t, files);
    expect(JSON.parse(migrate('.', 1, '--json')).error).toContain('multiple majors');
    for (const [file, text] of Object.entries(files)) expect(read(file)).toBe(text);
    expect(exists('src/styles.css')).toBe(false);
    expect(exists('installs.log')).toBe(false);
  },
);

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

test('keeps unresolved child sizing with its responsive parent and migrates an independent sibling', t => {
  const section =
    '<section fxLayout="row" fxLayout.xs="column"><i style="flex:none" fxFlex="50"></i><b fxFlex="100"></b></section>';
  const { read, migrate } = project(t, {
    'package.json': '{"dependencies":{"@angular/flex-layout":"15"}}',
    'src/card.html': section + '<div fxLayout="row"></div>',
  });
  const result = JSON.parse(migrate('.', 0, '--skip-install', '--json'));
  expect(result.warnings.join(' ')).toContain('fxLayout.xs');
  expect(JSON.parse(read('package.json')).dependencies['@angular/flex-layout']).toBe('15');
  expect(read('src/card.html')).toBe(section + '<div class="flex flex-row"></div>');
  expect(JSON.parse(migrate('.', 0, '--dry-run', '--json')).changes).toEqual([]);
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
])('rejects an unsafe or conflicting Tailwind $major prefix before writing', ({ major, styles, config }, t) => {
  const files = {
    'package.json': JSON.stringify({ dependencies: { tailwindcss: `^${major}.0.0` } }),
    'src/card.html': '<div fxLayout="row" fxLayout.xs="column"></div>',
    'src/styles.css': styles,
    ...(config ? { [config.includes('export default') ? 'tailwind.config.ts' : 'tailwind.config.cjs']: config } : {}),
  };
  const { exists, read, migrate } = project(t, files);
  for (const flags of [['--dry-run'], []]) {
    const report = JSON.parse(migrate('.', 1, '--json', ...flags));
    expect(report.error).toContain('Unsupported Tailwind prefix');
  }
  for (const [file, text] of Object.entries(files)) expect(read(file)).toBe(text);
  expect(exists('installs.log')).toBe(false);
  expect(exists('.postcssrc.json')).toBe(false);
  if (!config) expect(exists('tailwind.config.cjs')).toBe(false);
});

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
  const { exists, read, migrate } = project(t, files);
  for (const flags of [['--dry-run'], []]) {
    expect(JSON.parse(migrate('.', 1, '--json', ...flags)).error).toContain(error);
  }
  for (const [file, text] of Object.entries(files)) expect(read(file)).toBe(text);
  expect(exists('tailwind.config.cjs')).toBe(false);
  expect(exists('installs.log')).toBe(false);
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
  const { exists, read, migrate } = project(t, files);
  for (const flags of [['--dry-run'], []]) {
    expect(JSON.parse(migrate('.', 1, '--json', ...flags)).error).toContain(error);
  }
  for (const [file, text] of Object.entries(files)) expect(read(file)).toBe(text);
  expect(exists('tailwind.config.js')).toBe(false);
  expect(exists('installs.log')).toBe(false);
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
