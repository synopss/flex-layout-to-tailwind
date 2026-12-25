import { createRequire } from 'node:module';
import { posix } from 'node:path';
import { parse, type AtRule, type Root } from 'postcss';
import { rejectPrefix } from './config-prefix';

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

// Tailwind expands imports inside layers, selectors and conditional blocks.
// Only globally available utility and theme imports can cover every template.
function globalScope(rule: AtRule, params: string) {
  for (let parent = rule.parent; parent && parent.type !== 'root'; parent = parent.parent) {
    if (parent.type !== 'atrule' || parent.name !== 'layer') return false;
  }
  if (rule.name === 'theme') return true;
  // Strings were masked, including paths in source("...").
  return /^""(?:\s+(?:all|important|layer|(?:layer|source|prefix)\([^()]*\)|theme\((?:[^()]|prefix\([^()]*\))*\)))*$/.test(
    params,
  );
}

export function inspectStyles(before: string, file: string) {
  let root: Root;
  try {
    root = parse(before, { from: file });
  } catch {
    // Don't expose the stylesheet source in a parser diagnostic.
    throw new Error(`Cannot parse ${file}. Configure Tailwind manually or use --templates-only.`);
  }

  // Tailwind follows nested directives such as @layer theme { @theme prefix(tw) {} }.
  const rules: AtRule[] = [];
  root.walkAtRules(rule => {
    rules.push(rule);
  });
  const imports: AtRule[] = [];
  let globalTheme: boolean | undefined;
  let globalUtilities: boolean | undefined;
  let firstLocalThemeIsGlobal: boolean | undefined;
  let firstThemeIsReference: boolean | undefined;
  let prefix: string | undefined;
  let themePrefixed = false;
  for (const rule of rules) {
    if (rule.name !== 'theme') {
      if (rule.name !== 'import' && rule.name !== 'reference') continue;
      if (!/^(?:url\(\s*)?['"]?tailwindcss['"/)]/.test(rule.params)) continue;
      imports.push(rule);
    }
    // Ignore paths and source strings. Only a theme-bearing rule sets the v4
    // prefix, even when the utilities import itself specifies prefix(...).
    const params = rule.params.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
    const themeImport = /^(['"])tailwindcss(?:\/(?:index|theme)(?:\.css)?)?\1/.test(rule.params);
    if (rule.name === 'theme') {
      // The first local theme can capture variables from later imports.
      // A local block alone does not supply Tailwind's default tokens.
      firstLocalThemeIsGlobal ??= globalScope(rule, params);
    } else {
      const reference = rule.name === 'reference' || params.split(/\s+/).includes('reference');
      if (themeImport) firstThemeIsReference ??= reference;
      // Tailwind emits each part at its first active import. A later global
      // import cannot move print-only selectors or variables onto the screen.
      if (!reference) {
        const utilitiesImport = /^(['"])tailwindcss(?:\/(?:index|utilities)(?:\.css)?)?\1/.test(rule.params);
        const global = globalScope(rule, params);
        if (themeImport) globalTheme ??= global && firstLocalThemeIsGlobal !== false;
        if (utilitiesImport) globalUtilities ??= global;
      }
      // @reference takes only a path. Unlike @import, it ignores prefix(...).
      if (rule.name === 'reference') continue;
    }
    // Both prefix(tw) and theme(prefix(tw)) configure the imported theme.
    for (const match of params.matchAll(/(?:^|\s|\btheme\()prefix\b/g)) {
      const value = /^\(([a-z]+)\)(?=\s|\)|$)/.exec(params.slice(match.index + match[0].length))?.[1];
      if (!value) rejectPrefix(file, 'Tailwind 4 requires prefix(...) with lowercase letters only.');
      if (prefix && prefix !== value) rejectPrefix(file, 'Conflicting CSS prefixes.');
      prefix = value;
      if (rule.name === 'theme' || themeImport) themePrefixed = true;
    }
  }
  if (prefix && !themePrefixed) rejectPrefix(file, 'Specify prefix(...) on the Tailwind theme import.');
  return { before, file, root, rules, imports, globalTheme, globalUtilities, firstThemeIsReference, prefix };
}

// Tailwind 4 can prefer prefixed min-width defaults over the config's
// bounded screen queries. Register only the colliding variants, preserving
// the original theme variables used by min-* and max-* utilities.
function prefixedScreens(root: Root, warnings: string[]) {
  // Read only FLTT's own bundled definitions, never the project config.
  const bundled = createRequire(__filename)('../../stubs/config.js');
  const screens: Record<string, { raw: string }> = bundled.theme.screens;
  const custom = new Set<string>();
  root.walkAtRules('custom-variant', rule => {
    custom.add(rule.params.split(/\s+/)[0]);
  });
  root.walkAtRules('theme', theme => {
    theme.walkDecls(/^--breakpoint-/, declaration => {
      if (declaration.value !== 'initial') custom.add(declaration.prop.slice('--breakpoint-'.length));
    });
  });
  const lines: string[] = [];
  for (const name of ['sm', 'md', 'lg', 'xl']) {
    if (custom.has(name)) warnings.push(`Check the custom ${name} breakpoint. Its CSS definition was preserved.`);
    else lines.push(`@custom-variant ${name} (@media ${screens[name].raw});`);
  }
  return lines;
}

export function addStyles(
  styles: ReturnType<typeof inspectStyles>,
  major: number,
  config: string,
  warnings: string[],
  generatedConfig: boolean,
) {
  const { before, file, root, rules, imports } = styles;
  const layers = rules.filter(rule => rule.name === 'tailwind').map(rule => rule.params);
  const lines: string[] = [];
  // Both majors honor @config. Only the selected root config has been
  // checked for prefixes and screens.
  const configs = rules.filter(rule => rule.name === 'config');
  const expected = `../${config}`;
  for (const rule of configs) {
    const path = /^(['"])(.+)\1$/.exec(rule.params)?.[2];
    if (!path || posix.normalize(path) !== expected || (major === 3 ? configs.length > 1 : rule.parent !== root)) {
      throw new Error(
        `Unsupported @config in ${file}. Point it at "${expected}" or configure Tailwind manually and use --templates-only.`,
      );
    }
  }
  if (major === 4) {
    if (layers.length) {
      throw new Error('Found Tailwind 3 directives with Tailwind 4. Upgrade the stylesheet or use --templates-only.');
    }
    if (!imports.length) lines.push('@import "tailwindcss";');
    else {
      if (!styles.globalTheme || !styles.globalUtilities) {
        throw new Error(
          `Incomplete Tailwind setup in ${file}. Import "tailwindcss" or both its theme and utilities globally before migrating.`,
        );
      }
      // When a reference loads the theme first, Tailwind 4 can emit a gap
      // using var(--spacing) without a definition or fallback.
      if (styles.firstThemeIsReference) {
        throw new Error(`Unsupported Tailwind import order in ${file}. Import the active theme before referencing it.`);
      }
    }

    if (!configs.length) lines.push(`@config "${expected}";`);
    if (generatedConfig && styles.prefix) lines.push(...prefixedScreens(root, warnings));
  } else {
    // Tailwind 3 inserts the generated selectors at the directive's location.
    // A print-only utilities block cannot style the migrated screen layout.
    if (rules.some(rule => rule.name === 'tailwind' && rule.params === 'utilities' && rule.parent !== root)) {
      throw new Error(`Unsupported @tailwind utilities in ${file}. Place the directive at the top level.`);
    }
    const directives = ['base', 'components', 'utilities'];
    const missing = directives.filter(name => !layers.includes(name)).map(name => `@tailwind ${name};`);
    if (missing.length === directives.length) lines.push(...missing);
    else if (missing.length) warnings.push(`Partial Tailwind setup. Review missing directives: ${missing.join(' ')}`);
  }
  return insertRules(before, root, lines);
}
