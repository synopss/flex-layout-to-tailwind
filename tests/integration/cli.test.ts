import { spawnSync } from 'node:child_process';
import { existsSync, symlinkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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
