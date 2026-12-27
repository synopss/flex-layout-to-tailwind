import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Change, readOptional } from '../migrator/file-migrator';
import type { MigrationOptions } from '../migrator/migrator';
import { installCommand } from '../util/package-manager';
import type { TailwindPrefix } from '../util/prefix';
import { planPackages } from './dependencies-update';
import { configPrefix, rejectPrefix } from './config-prefix';
import { addStyles, inspectStyles } from './stylesheet';

function configStub(filename: string): string {
  const readStub = (name: string) => readFileSync(join(__dirname, '../../stubs', name), 'utf8');
  return readStub(filename).replace('__CONFIG__', readStub('config.js').replace('module.exports =', '').trim());
}

// Inspect the configuration once before conversion. Package removal must wait
// until all template and inline-reference warnings have been collected.
export function inspectTailwind(root: string) {
  const manifest = readOptional(root, 'package.json');
  if (!manifest || !lstatSync(join(root, 'src'), { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error('Expected a package.json and src/ directory. Use --templates-only for standalone templates.');
  }

  const entries = readdirSync(root);
  const configs = entries.filter(name => /^tailwind\.config\.[cm]?[jt]s$/.test(name));
  if (configs.length > 1) throw new Error('Multiple Tailwind configs found. Keep one root config before migrating.');
  const name = configs[0];
  const existing = name && readOptional(root, name);
  const jsPrefix = existing && configPrefix(name, existing);

  const styles =
    readdirSync(join(root, 'src')).find(name => /^styles\.(css|scss|sass|less)$/.test(name)) ?? 'styles.css';
  const file = 'src/' + styles;
  const before = readOptional(root, file);
  const css = styles.endsWith('.css') ? inspectStyles(before ?? '', file) : undefined;

  let prefix: TailwindPrefix | undefined;
  if (jsPrefix && css?.prefix) rejectPrefix(name, `Conflicting prefixes in ${name} and ${file}.`);
  if (jsPrefix) prefix = { major: 3, prefix: jsPrefix };
  if (css?.prefix) prefix = { major: 4, prefix: css.prefix };

  return { root, manifest, entries, name, existing, file, before, css, prefix };
}

function planPostCSS(root: string, entries: string[], changes: Change[], warnings: string[]) {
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

export function setupTailwind(
  setup: ReturnType<typeof inspectTailwind>,
  changes: Change[],
  warnings: string[],
  options: MigrationOptions,
) {
  const { root, manifest, entries, name, existing, file, before, css, prefix } = setup;
  const { major, changed, packageManager } = planPackages(manifest, changes, warnings, options.tailwind);
  if (prefix && prefix.major !== major) {
    if (major === 4) rejectPrefix(name, 'Use prefix(...) on the Tailwind 4 CSS import.');
    rejectPrefix(file, 'Set the prefix in the Tailwind 3 config.');
  }

  const extension = options.configExtension ?? (major === 4 ? 'cjs' : 'js');
  const config = name ?? `tailwind.config.${extension}`;
  if (existing === undefined) changes.push({ file: config, before: undefined, after: configStub(config) });
  else if (!existing.includes('gt-xs') || !existing.includes('lt-md') || !/screen\s+and\s*\(/i.test(existing)) {
    warnings.push(
      `Check ${config} for Flex-Layout breakpoint aliases and screen-only media queries. Existing config was preserved.`,
    );
  }

  if (major === 4) planPostCSS(root, entries, changes, warnings);

  if (!css) {
    // A CSS parser cannot safely determine insertion points in Sass or Less.
    const directives =
      major === 4
        ? `@import "tailwindcss"; and @config "../${config}";`
        : '@tailwind base; @tailwind components; @tailwind utilities;';
    warnings.push(`${file}: configure Tailwind ${major} in a separate global CSS file with ${directives}`);
  } else {
    const after = addStyles(css, major, config, warnings, existing === undefined);
    if (after !== before) changes.push({ file, before, after });
    if (before === undefined) warnings.push('Register src/styles.css as a global stylesheet in the Angular build.');
  }

  if (options.skipInstall) {
    if (changed) warnings.push('Install dependencies after reviewing package.json.');
    return;
  }
  if (!changed && !options.forceInstallDependencies) return;
  return installCommand(root, !!options.forceInstallDependencies, packageManager);
}
