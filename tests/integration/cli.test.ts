import { spawnSync } from 'node:child_process';
import { symlinkSync } from 'node:fs';
import { join, matchesGlob } from 'node:path';
import { expect, test } from 'vitest';
import { cli, project } from './project';

type TerminalOptions = {
  stdout?: boolean;
  stderr?: boolean;
  env?: NodeJS.ProcessEnv;
  json?: boolean;
  missing?: boolean;
};

// Simulate each terminal independently while capturing both streams in pipes.
function runTerminal(cwd: string, options: TerminalOptions) {
  const { stdout = true, stderr = true, env, json, missing } = options;
  const setup = `process.stdout.isTTY = ${stdout}; process.stderr.isTTY = ${stderr}; require(process.argv[1])`;
  const args = ['-e', setup, cli, '--input', missing ? 'missing' : 'card.html', '--dry-run'];
  if (json) args.push('--json');

  const result = spawnSync(process.execPath, args, {
    cwd,
    encoding: 'utf8',
    timeout: 15000,
    env: {
      ...process.env,
      CI: undefined,
      NO_COLOR: undefined,
      FORCE_COLOR: '1',
      NODE_DISABLE_COLORS: undefined,
      ...env,
    },
  });
  if (result.error) throw result.error;
  expect(result.status, result.stderr).toBe(missing ? 1 : 0);
  return result;
}

const terminalFiles = { 'card.html': '<div fxLayout="row"></div><span [fxFlex]="size"></span>' };

test('styles interactive reports and warnings independently', t => {
  const { cwd } = project(t, terminalFiles);
  const report = runTerminal(cwd, { stderr: false });
  expect(report.stdout).toContain('\x1b[36mDry run:');
  expect(report.stdout).toContain('\x1b[1mcard.html');
  expect(report.stderr).toMatch(/^Review: card.html/);

  const redirected = runTerminal(cwd, { stdout: false });
  expect(redirected.stdout).not.toContain('\x1b');
  expect(redirected.stderr).toContain('\x1b[33mReview:');
  expect(runTerminal(cwd, { missing: true }).stderr).toContain('\x1b[31mError:');
});

test.for([{ CI: 'true' }, { NO_COLOR: '1', FORCE_COLOR: undefined }])('keeps output plain with %j', (env, t) => {
  const { cwd } = project(t, terminalFiles);
  const result = runTerminal(cwd, { env });
  expect(result.stdout + result.stderr).not.toContain('\x1b');
});

test('returns plain JSON for both success and failure in a terminal', t => {
  const { cwd } = project(t, terminalFiles);
  const report = runTerminal(cwd, { json: true });
  expect(JSON.parse(report.stdout).changes).toEqual(['card.html']);
  expect(report.stderr).toBe('');

  const failure = runTerminal(cwd, { json: true, missing: true });
  expect(JSON.parse(failure.stdout).error).toContain('does not exist');
  expect(failure.stderr).toBe('');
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
  expect(read('tailwind.config.js')).toContain('screen and (min-width: 0px) and (max-width: 599.98px)');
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

test.for([
  '<img src.xs="small.jpg">',
  '<img [src.md]="image">',
  '<img *ngIf="photos.length > 0" [src.xs]="thumb">',
  '<img [src.xs]="thumb" *ngIf="photos.length > 0">',
  String.raw`<img\n*ngIf=\'size > 0\'\nsrc.md=\'thumb\'>`,
  '<img [alt]="size < 10 ? small : large" data-bind-src.lt-lg="thumb">',
  '<img data-src.xs="{{ thumb }}">',
  '<i [ngStyle.sm]="style"></i>',
  '<div ngClass.gt-sm="card"></div>',
])('keeps Flex-Layout for responsive inputs inside inline templates: %s', (template, t) => {
  const { read, migrate } = project(t, {
    'package.json': JSON.stringify({ dependencies: { '@angular/flex-layout': '15' } }),
    'src/card.ts': `type Options = Partial<Style>; const template = '${template}';`,
  });
  const result = migrate('.', 0, '--skip-install');
  expect(result).toContain('src/card.ts');
  expect(JSON.parse(read('package.json')).dependencies['@angular/flex-layout']).toBe('15');
});

test('ignores ordinary inline attributes and responsive-looking text', t => {
  const { read, migrate } = project(t, {
    'package.json': JSON.stringify({ dependencies: { '@angular/flex-layout': '15' } }),
    'src/card.ts': `const template = '<img data-src.xs="lazy.jpg" title="Enter src.xs here" [ngClass]="classes" [src]="photo"><video src.md="movie.mp4"></video>';`,
  });
  const result = migrate('.', 0, '--skip-install');
  expect(result).not.toContain('src/card.ts');
  expect(JSON.parse(read('package.json')).dependencies['@angular/flex-layout']).toBeUndefined();
});
