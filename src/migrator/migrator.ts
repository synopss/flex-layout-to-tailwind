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

const htmlFile = /\.html?$/i;
const scriptFile = /\.[cm]?[jt]s$/;

function resolveTarget(input: string, options: MigrationOptions) {
  const target = resolve(input);
  const stat = lstatSync(target, { throwIfNoEntry: false });
  if (!stat) throw new Error(`The input path ${target} does not exist.`);
  if (stat.isFile() && htmlFile.test(target)) {
    return { root: dirname(target), file: basename(target), templatesOnly: true };
  }
  if (!stat.isDirectory()) {
    throw new Error('Choose a project directory or an .html or .htm file, not a link.');
  }

  const templatesOnly = options.templatesOnly || !!lstatSync(resolve(target, 'nx.json'), { throwIfNoEntry: false });
  return { root: target, templatesOnly };
}

function planMigration(input: string, options: MigrationOptions) {
  const { root, file: singleFile, templatesOnly } = resolveTarget(input, options);
  const changes: Change[] = [];
  const skipped: string[] = [];
  const warnings: string[] = [];
  let templates = 0;

  const setup = templatesOnly ? undefined : inspectTailwind(root);
  const files = singleFile ? [singleFile] : projectFiles(root, skipped);

  for (const file of files) {
    if (htmlFile.test(file)) {
      templates++;
      const before = readOptional(root, file);
      if (before === undefined) throw new Error(`Missing template: ${file}`);

      const result = transformTemplate(before, setup?.prefix);
      for (const warning of result.warnings) warnings.push(`${file}: ${warning}`);
      if (before === result.html) skipped.push(file);
      else changes.push({ file, before, after: result.html });
      continue;
    }

    if (templatesOnly || !scriptFile.test(file)) continue;
    const source = readOptional(root, file) ?? '';
    if (/@angular\/flex-layout|\b(?:fx|gd)[A-Z]\w*\b/.test(source) || hasInlineResponsiveInputs(source)) {
      warnings.push(`${file}: review Flex-Layout imports or inline templates manually.`);
    }
  }

  // Setup uses the complete warning list to decide whether Flex-Layout can be removed.
  const install = setup && setupTailwind(setup, changes, warnings, options);
  if (!setup && !singleFile && !options.templatesOnly) {
    warnings.push('Nx workspace: templates only. Configure Tailwind and dependencies manually.');
  }

  return { root, templates, changes, skipped, warnings, install };
}

export function migrate(input: string, options: MigrationOptions = {}) {
  const { root, templates, changes, skipped, warnings, install } = planMigration(input, options);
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
