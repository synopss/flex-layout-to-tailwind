import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Change, readOptional } from '../migrator/file-migrator';
import type { MigrationOptions } from '../migrator/migrator';
import { installCommand } from '../util/package-manager';
import type { TailwindPrefix } from '../util/prefix';
import { planPackages } from './dependencies-update';
import { addStyles, inspectStyles, rejectPrefix } from './stylesheet';

function configStub(filename: string): string {
  const readStub = (name: string) => readFileSync(join(__dirname, '../../stubs', name), 'utf8');
  return readStub(filename).replace('__CONFIG__', readStub('config.js').replace('module.exports =', '').trim());
}

// Follow simple aliases of the exported object without executing config code.
// Unrelated plugin options and reads such as module.exports[key] are harmless.
function checkPrefixWrites(config: string, source: string, identifier?: string) {
  const aliases = new Set(['module.exports']);
  if (identifier) aliases.add(identifier);
  const assignment = /^(?:\s*\))*\s*(?:\?\?|\|\||&&|\+)?=(?!=|>)/;
  // Parentheses, simple TypeScript casts and non-null assertions keep the
  // same object. Capture only the underlying name in all three checks.
  const reference = String.raw`(?:\(\s*)*(module\s*\.\s*exports|[\w$]+)(?:\s+as\s+[\w$.]+|!|\s*\))*`;
  const references = new RegExp(
    String.raw`(?<![\w$])([\w$]+)(?:\s*:\s*[\w.]+)?\s*=\s*${reference}(?=[ \t]*(?:[;,\r\n]|$))`,
    'g',
  );
  for (const [, alias, target] of source.matchAll(references)) {
    if (aliases.has(target.replace(/\s+/g, ''))) aliases.add(alias);
  }
  const mutations = new RegExp(
    String.raw`\b(Object\s*\.\s*(?:assign|definePropert(?:y|ies))|Reflect\s*\.\s*(?:set|defineProperty|deleteProperty))\s*\(\s*${reference}\s*,`,
    'g',
  );
  for (const match of source.matchAll(mutations)) {
    if (!aliases.has(match[2].replace(/\s+/g, ''))) continue;
    if (!/(?:assign|defineProperties)$/.test(match[1])) {
      const key = /^\s*("[\w-]*")\s*[,)]/.exec(source.slice(match.index + match[0].length))?.[1];
      if (key && key !== '"prefix"') continue;
    }
    rejectPrefix(config, 'A mutation may override the exported prefix.');
  }
  const access = new RegExp(String.raw`(?<![\w$])(delete\b\s*)?${reference}\s*((?:\?\.\s*)?\[|\??\.\s*prefix\b)`, 'g');
  for (const match of source.matchAll(access)) {
    if (!aliases.has(match[2].replace(/\s+/g, ''))) continue;
    const start = match.index + match[0].length;
    if (!match[3].endsWith('[')) {
      if (match[1] || assignment.test(source.slice(start)))
        rejectPrefix(config, 'Set the prefix directly in the exported config object.');
      continue;
    }
    let end = start;
    let depth = 1;
    while (depth && end < source.length) {
      if (source[end] === '[') depth++;
      if (source[end] === ']') depth--;
      end++;
    }
    if (!match[1] && !assignment.test(source.slice(end))) continue;
    const key = source.slice(start, end - 1).trim();
    if (key !== '"prefix"' && /^"[\w-]*"$/.test(key)) continue;
    rejectPrefix(config, 'A computed mutation may override the exported prefix.');
  }
}

function configPrefix(config: string, contents: string) {
  // Never load the target's JS/TS. Keep only simple string literals, hiding
  // comment-like characters in URLs and glob patterns before matching keys.
  const masked = contents.replace(
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    token => {
      if (token.startsWith('/')) return ' ';
      const value = token.slice(1, -1);
      return /^[\w-]*$/.test(value) ? `"${value}"` : '"?"';
    },
  );
  // Normalize both CommonJS spellings for export, alias and write checks.
  const source = masked.replace(/\bmodule\s*\[\s*"exports"\s*\]/g, 'module.exports');
  // Plugin options and theme maps can have unrelated keys named prefix.
  const exportsPattern = /(?:\bmodule\s*\.\s*exports\s*=(?!=)|\bexport\s+default\b)\s*/g;
  const exported = exportsPattern.exec(source);
  if (exported && exportsPattern.test(source)) rejectPrefix(config, 'Multiple config exports.');
  const target = exported && source.slice(exported.index + exported[0].length);
  const identifier = target ? /^([\w$]+)[ \t]*(?:;|[\r\n]|$)/.exec(target)?.[1] : undefined;
  checkPrefixWrites(config, source, identifier);
  let object = target;
  if (target && !target.startsWith('{')) {
    const declaration = Array.from(source.matchAll(/\bconst\s+([\w$]+)(?:\s*:\s*[\w.]+)?\s*=\s*(?=\{)/g)).find(
      match => match[1] === identifier,
    );
    object = declaration ? source.slice(declaration.index + declaration[0].length) : null;
  }
  if (!object) {
    if (/\bprefix\b|\.\.\./.test(source)) rejectPrefix(config, 'Cannot identify the exported config object.');
    return;
  }
  let unresolvedOverride = false;
  const key = /^\s*(?:get\s+)?(?:prefix|"prefix"|\[\s*"prefix"\s*\])(?=\s*[:,}(])/;
  let depth = 0;
  let prefix: string | undefined;
  for (const match of object.matchAll(/[{}()[\],]/g)) {
    if ('}])'.includes(match[0])) {
      if (--depth === 0) break;
      continue;
    }
    if ('{[('.includes(match[0])) depth++;
    if (depth !== 1) continue;
    const rest = object.slice(match.index + 1);
    // A computed key can resolve to "prefix" at runtime. Like a spread,
    // it is safe only when a later literal sets the final prefix.
    if (/^\s*(?:\.\.\.|(?:(?:get|set|async)\s*)?\*?\s*\[(?!\s*"[\w-]*"\s*\]))/.test(rest)) {
      unresolvedOverride = true;
    }
    const property = key.exec(rest);
    if (!property) continue;
    const value = /^\s*:\s*"([\w-]*)"(?:\s+as\s+const)?\s*[,}]/.exec(rest.slice(property[0].length))?.[1];
    if (value === undefined) rejectPrefix(config, 'Use a static string with letters, digits, underscores or hyphens.');
    if (prefix !== undefined && prefix !== value) rejectPrefix(config, 'Conflicting config prefixes.');
    prefix = value;
    unresolvedOverride = false;
  }
  if (unresolvedOverride)
    rejectPrefix(config, 'A spread or computed key may override the prefix. Set the prefix last.');
  return prefix;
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
  const config = name ?? `tailwind.config.${options.configExtension ?? (major === 4 ? 'cjs' : 'js')}`;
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

  if (!css) {
    // A CSS parser cannot safely determine insertion points in Sass or Less.
    const directives =
      major === 4
        ? `@import "tailwindcss"; and @config "../${config}";`
        : '@tailwind base; @tailwind components; @tailwind utilities;';
    warnings.push(`${file}: configure Tailwind ${major} in a separate global CSS file with ${directives}`);
  } else {
    const after = addStyles(css, major, config, warnings);
    if (after !== before) changes.push({ file, before, after });
    if (before === undefined) warnings.push('Register src/styles.css as a global stylesheet in the Angular build.');
  }
  if (changed && options.skipInstall) warnings.push('Install dependencies after reviewing package.json.');
  if (options.skipInstall || !(changed || options.forceInstallDependencies)) return;
  return installCommand(root, !!options.forceInstallDependencies, packageManager);
}
