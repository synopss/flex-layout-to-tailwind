import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Change, readOptional } from '../migrator/file-migrator';
import type { MigrationOptions } from '../migrator/migrator';
import { installCommand } from '../util/package-manager';
import { planPackages } from './dependencies-update';

function configStub(filename: string): string {
  const readStub = (name: string) => readFileSync(join(__dirname, '../../stubs', name), 'utf8');
  return readStub(filename).replace('__CONFIG__', readStub('config.js').replace('module.exports =', '').trim());
}

function addStyles(before: string, major: number, config: string, warnings: string[]) {
  const eol = before.includes('\r\n') ? '\r\n' : '\n';
  const lines: string[] = [];
  if (major === 4) {
    if (/^\s*@tailwind\b/m.test(before)) {
      throw new Error('Found Tailwind 3 directives with Tailwind 4. Upgrade the stylesheet or use --templates-only.');
    }
    const match = /^\s*@import\s+['"]tailwindcss['"][^;]*;/m.exec(before);
    const include = `@config "../${config}";`;
    if (!match) lines.push('@import "tailwindcss";');
    if (!/^\s*@config\b/m.test(before)) {
      if (match) return before.replace(match[0], match[0] + eol + include);
      lines.push(include);
    }
  } else {
    const directives = ['base', 'components', 'utilities'].map(name => `@tailwind ${name};`);
    const existing = before.split(/\r?\n/).map(line => line.trim());
    const missing = directives.filter(line => !existing.includes(line));
    if (missing.length === directives.length) lines.push(...directives);
    else if (missing.length) warnings.push(`Partial Tailwind setup. Review missing directives: ${missing.join(' ')}`);
  }
  return lines.length ? lines.join(eol) + eol + (before ? eol + before : '') : before;
}

export function setupTailwind(root: string, changes: Change[], warnings: string[], options: MigrationOptions) {
  const manifest = readOptional(root, 'package.json');
  if (!manifest || !lstatSync(join(root, 'src'), { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('Expected a package.json and src/ directory. Use --templates-only for standalone templates.');
  }
  const { major, changed, packageManager } = planPackages(manifest, changes, warnings, options.tailwind);
  const entries = readdirSync(root);
  const config =
    entries.find(name => /^tailwind\.config\.[cm]?[jt]s$/.test(name)) ??
    `tailwind.config.${options.configExtension ?? (major === 4 ? 'cjs' : 'js')}`;
  const existing = readOptional(root, config);
  if (existing === undefined) changes.push({ file: config, before: undefined, after: configStub(config) });
  else if (!existing.includes('gt-xs') || !existing.includes('lt-md')) {
    warnings.push(`Check ${config} for Flex-Layout breakpoint aliases. Existing config was preserved.`);
  }

  if (major === 4) {
    const postcss = entries.find(name => /^(\.postcssrc(\..+)?|postcss\.config\..+)$/.test(name));
    if (!postcss) {
      changes.push({
        file: '.postcssrc.json',
        before: undefined,
        after: '{\n  "plugins": { "@tailwindcss/postcss": {} }\n}\n',
      });
    } else if (!readOptional(root, postcss)?.includes('@tailwindcss/postcss')) {
      warnings.push(`Add @tailwindcss/postcss to ${postcss} manually.`);
    }
  }

  const styles =
    readdirSync(join(root, 'src')).find(name => /^styles\.(css|scss|sass|less)$/.test(name)) ?? 'styles.css';
  const file = 'src/' + styles;
  const before = readOptional(root, file);
  if (major === 4 && !styles.endsWith('.css')) {
    warnings.push(
      `${file}: configure Tailwind 4 in a separate global CSS file with @import "tailwindcss"; and @config "../${config}";`,
    );
  } else {
    const after = addStyles(before ?? '', major, config, warnings);
    if (after !== before) changes.push({ file, before, after });
    if (before === undefined) warnings.push('Register src/styles.css as a global stylesheet in the Angular build.');
  }
  if (changed && options.skipInstall) warnings.push('Install dependencies after reviewing package.json.');
  if (options.skipInstall || !(changed || options.forceInstallDependencies)) return;
  return installCommand(root, !!options.forceInstallDependencies, packageManager);
}
