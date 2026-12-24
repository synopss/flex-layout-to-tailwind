import { posix } from 'node:path';
import { parse, type Root } from 'postcss';

export function rejectPrefix(file: string, reason: string): never {
  throw new Error(`Unsupported Tailwind prefix in ${file}. ${reason} Resolve the prefix before migrating.`);
}

// Keep the original text, including comments, BOM and line endings.
// CSS imports must precede the rules Tailwind generates.
function insertRules(before: string, root: Root, lines: string[]) {
  if (!lines.length) return before;
  const eol = before.includes('\r\n') ? '\r\n' : '\n';
  const bom = root.source?.input.hasBOM ? 1 : 0;
  let offset = bom;
  for (const node of root.nodes) {
    if (node.type === 'comment') continue;
    if (node.type !== 'atrule' || node.nodes || !/^(charset|import|layer)$/i.test(node.name)) break;
    offset = bom + node.source!.end!.offset;
  }
  const header = before.slice(0, offset);
  const rest = before.slice(offset);
  const separator = offset === bom ? '' : (header.endsWith(';') ? '' : ';') + eol;
  return header + separator + lines.join(eol) + eol + (rest && !rest.startsWith(eol) ? eol : '') + rest;
}

export function inspectStyles(before: string, file: string) {
  let root: Root;
  try {
    root = parse(before, { from: file });
  } catch {
    // Don't expose the stylesheet source in a parser diagnostic.
    throw new Error(`Cannot parse ${file}. Configure Tailwind manually or use --templates-only.`);
  }

  const rules = root.nodes.filter(node => node.type === 'atrule');
  const imports = rules.filter(
    rule =>
      (rule.name === 'import' || rule.name === 'reference') && /^(?:url\(\s*)?['"]?tailwindcss['"/)]/.test(rule.params),
  );
  const activeImports = [];
  let firstThemeIsReference: boolean | undefined;
  let prefix: string | undefined;
  let themePrefixed = false;
  for (const rule of [...imports, ...rules.filter(rule => rule.name === 'theme')]) {
    // Ignore paths and source strings. Only a theme-bearing rule sets the v4
    // prefix, even when the utilities import itself specifies prefix(...).
    const params = rule.params.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
    const themeImport = /^(['"])tailwindcss(?:\/(?:index|theme)(?:\.css)?)?\1/.test(rule.params);
    if (rule.name !== 'theme') {
      const reference = rule.name === 'reference' || params.split(/\s+/).includes('reference');
      if (themeImport) firstThemeIsReference ??= reference;
      if (!reference) activeImports.push(rule);
      // @reference takes only a path. Unlike @import, it ignores prefix(...).
      if (rule.name === 'reference') continue;
    }
    for (const match of params.matchAll(/(?:^|\s)prefix\b/g)) {
      const value = /^\(([a-z]+)\)(?=\s|$)/.exec(params.slice(match.index + match[0].length))?.[1];
      if (!value) rejectPrefix(file, 'Tailwind 4 requires prefix(...) with lowercase letters only.');
      if (prefix && prefix !== value) rejectPrefix(file, 'Conflicting CSS prefixes.');
      prefix = value;
      if (rule.name === 'theme' || themeImport) themePrefixed = true;
    }
  }
  if (prefix && !themePrefixed) rejectPrefix(file, 'Specify prefix(...) on the Tailwind theme import.');
  return { before, file, root, rules, imports, activeImports, firstThemeIsReference, prefix };
}

export function addStyles(styles: ReturnType<typeof inspectStyles>, major: number, config: string, warnings: string[]) {
  const { before, file, root, rules, imports } = styles;
  const layers = rules.filter(rule => rule.name === 'tailwind').map(rule => rule.params);
  const lines: string[] = [];
  // Both majors honor @config. Only the selected root config has been
  // checked for prefixes and screens.
  // Tailwind 3 also searches nested rules for @config.
  let hasConfig = false;
  const expected = `../${config}`;
  root.walkAtRules('config', rule => {
    const path = /^(['"])(.+)\1$/.exec(rule.params)?.[2];
    if (!path || posix.normalize(path) !== expected || (major === 3 ? hasConfig : rule.parent !== root)) {
      throw new Error(
        `Unsupported @config in ${file}. Point it at "${expected}" or configure Tailwind manually and use --templates-only.`,
      );
    }
    hasConfig = true;
  });
  if (major === 4) {
    if (layers.length) {
      throw new Error('Found Tailwind 3 directives with Tailwind 4. Upgrade the stylesheet or use --templates-only.');
    }
    if (!imports.length) lines.push('@import "tailwindcss";');
    else {
      // Split imports need both the utility generator and the theme tokens
      // used by classes such as gap-4. URL imports are not expanded by Tailwind.
      const entries = styles.activeImports.map(rule =>
        /^(['"])tailwindcss(?:\/([\w-]+)(?:\.css)?)?\1(?:\s|$)/.exec(rule.params),
      );
      const full = entries.some(entry => entry && (!entry[2] || entry[2] === 'index'));
      const split = ['theme', 'utilities'].every(name => entries.some(entry => entry?.[2] === name));
      if (!full && !split) {
        throw new Error(
          `Incomplete Tailwind setup in ${file}. Import "tailwindcss" or both its theme and utilities before migrating.`,
        );
      }
      // When a reference loads the theme first, Tailwind 4 can emit a gap
      // using var(--spacing) without a definition or fallback.
      if (styles.firstThemeIsReference) {
        throw new Error(`Unsupported Tailwind import order in ${file}. Import the active theme before referencing it.`);
      }
    }

    if (!hasConfig) lines.push(`@config "${expected}";`);
  } else {
    const directives = ['base', 'components', 'utilities'];
    const missing = directives.filter(name => !layers.includes(name)).map(name => `@tailwind ${name};`);
    if (missing.length === directives.length) lines.push(...missing);
    else if (missing.length) warnings.push(`Partial Tailwind setup. Review missing directives: ${missing.join(' ')}`);
  }
  return insertRules(before, root, lines);
}
