import { lstatSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { inspectTailwind, setupTailwind } from '../cli/setup-tailwind';
import { hasInlineResponsiveInputs, transformTemplate } from '../converter/transform';
import { runInstall } from '../util/package-manager';
import { applyChanges, Change, readOptional } from './file-migrator';
import { projectFiles } from './folder-migrator';

export interface MigrationOptions {
  dryRun?: boolean;
  skipInstall?: boolean;
  templatesOnly?: boolean;
  tailwind?: '3' | '4';
  configExtension?: 'js' | 'cjs' | 'ts';
  forceInstallDependencies?: boolean;
}

export function migrate(input: string, options: MigrationOptions = {}) {
  const target = resolve(input);
  const stat = lstatSync(target, { throwIfNoEntry: false });
  if (!stat) throw new Error(`The input path ${target} does not exist.`);
  const single = stat.isFile();
  if (!stat.isDirectory() && !(single && /\.html?$/i.test(target))) {
    throw new Error('Choose a project directory or an .html or .htm file, not a link.');
  }

  const root = single ? dirname(target) : target;
  const changes: Change[] = [];
  const skipped: string[] = [];
  const warnings: string[] = [];
  let templates = 0;
  let install: string | undefined;

  const templatesOnly =
    single || options.templatesOnly || !!lstatSync(resolve(root, 'nx.json'), { throwIfNoEntry: false });
  const setup = templatesOnly ? undefined : inspectTailwind(root);
  const files = single ? [basename(target)] : projectFiles(root, skipped);

  for (const file of files) {
    if (/\.html?$/i.test(file)) {
      templates++;
      const before = readOptional(root, file);
      if (before === undefined) throw new Error(`Missing template: ${file}`);

      const result = transformTemplate(before, setup?.prefix);
      for (const warning of result.warnings) warnings.push(`${file}: ${warning}`);
      if (before === result.html) skipped.push(file);
      else changes.push({ file, before, after: result.html });
      continue;
    }

    if (templatesOnly || !/\.[cm]?[jt]s$/.test(file)) continue;
    const source = readOptional(root, file) ?? '';
    if (/@angular\/flex-layout|\b(?:fx|gd)[A-Z]\w*\b/.test(source) || hasInlineResponsiveInputs(source)) {
      warnings.push(`${file}: review Flex-Layout imports or inline templates manually.`);
    }
  }

  if (setup) {
    install = setupTailwind(setup, changes, warnings, options);
  } else if (!single && !options.templatesOnly) {
    warnings.push('Nx workspace: templates only. Configure Tailwind and dependencies manually.');
  }

  if (!options.dryRun) {
    applyChanges(root, changes, install ? () => runInstall(root, install) : undefined);
  }

  return {
    dryRun: !!options.dryRun,
    templates,
    changes: changes.map(change => change.file),
    skipped,
    warnings,
    install: install ?? null,
  };
}
