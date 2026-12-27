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
  let separator = '';
  if (offset !== bom) separator = header.endsWith(';') ? eol : ';' + eol;
  const blankLine = rest && !rest.startsWith(eol) ? eol : '';
  return header + separator + lines.join(eol) + eol + blankLine + rest;
}

// Tailwind expands imports inside layers, selectors and conditional blocks.
// Only globally available utility and theme imports can cover every template.
function globalScope(rule: AtRule, params: string) {
  for (let parent = rule.parent; parent && parent.type !== 'root'; parent = parent.parent) {
    if (parent.type !== 'atrule' || parent.name !== 'layer') return false;
  }
  if (rule.name === 'theme') return true;
  // Quoted paths are masked. Allow layer(utilities) and prefix(tw), but
  // reject conditions like print that restrict the import to one medium.
  const globalImport =
    /^""(?:\s+(?:all|important|layer|(?:layer|source|prefix)\([^()]*\)|theme\((?:[^()]|prefix\([^()]*\))*\)))*$/;
  return globalImport.test(params);
}

function readRulePrefix(params: string, file: string, existing?: string) {
  let prefix: string | undefined;
  // Both prefix(tw) and theme(prefix(tw)) configure the imported theme.
  for (const match of params.matchAll(/(?:^|\s|\btheme\()prefix\b/g)) {
    const value = /^\(([a-z]+)\)(?=\s|\)|$)/.exec(params.slice(match.index + match[0].length))?.[1];
    if (!value) rejectPrefix(file, 'Tailwind 4 requires prefix(...) with lowercase letters only.');
    const previous = prefix ?? existing;
    if (previous && previous !== value) rejectPrefix(file, 'Conflicting CSS prefixes.');
    prefix = value;
  }
  return prefix;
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
  return { before, file, root, rules, ...inspectImports(rules, file) };
}

function isTailwindImport(rule: AtRule) {
  if (rule.name !== 'import' && rule.name !== 'reference') return false;
  return /^(?:url\(\s*)?['"]?tailwindcss['"/)]/.test(rule.params);
}

const themePath = /^(['"])tailwindcss(?:\/(?:index|theme)(?:\.css)?)?\1/;
const utilitiesPath = /^(['"])tailwindcss(?:\/(?:index|utilities)(?:\.css)?)?\1/;

function inspectImports(rules: AtRule[], file: string) {
  const imports: AtRule[] = [];
  let globalTheme: boolean | undefined;
  let globalUtilities: boolean | undefined;
  let firstLocalThemeIsGlobal: boolean | undefined;
  let firstThemeIsReference: boolean | undefined;
  let prefix: string | undefined;
  let themePrefixed = false;
  for (const rule of rules) {
    const localTheme = rule.name === 'theme';
    if (!localTheme && !isTailwindImport(rule)) continue;
    // Ignore paths and source strings. Only a theme-bearing rule sets the v4
    // prefix, even when the utilities import itself specifies prefix(...).
    const params = rule.params.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
    const suppliesTheme = localTheme || themePath.test(rule.params);
    if (localTheme) {
      // The first local theme can capture variables from later imports.
      // A local block alone does not supply Tailwind's default tokens.
      firstLocalThemeIsGlobal ??= globalScope(rule, params);
    } else {
      imports.push(rule);
      const reference = rule.name === 'reference' || params.split(/\s+/).includes('reference');
      if (suppliesTheme) firstThemeIsReference ??= reference;
      // @reference takes only a path. Unlike @import, it ignores prefix(...).
      if (rule.name === 'reference') continue;

      // A later global import cannot move print-only selectors or variables
      // onto the screen. Only the first active import sets each scope.
      if (!reference) {
        const global = globalScope(rule, params);
        if (suppliesTheme) globalTheme ??= global && firstLocalThemeIsGlobal !== false;
        if (utilitiesPath.test(rule.params)) globalUtilities ??= global;
      }
    }

    const declared = readRulePrefix(params, file, prefix);
    if (declared) {
      prefix = declared;
      if (suppliesTheme) themePrefixed = true;
    }
  }
  if (prefix && !themePrefixed) rejectPrefix(file, 'Specify prefix(...) on the Tailwind theme import.');
  return { imports, globalTheme, globalUtilities, firstThemeIsReference, prefix };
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

type Stylesheet = ReturnType<typeof inspectStyles>;

function checkConfig(styles: Stylesheet, major: number, expected: string) {
  const { rules, file, root } = styles;
  // Both majors honor @config. Only the selected root config has been
  // checked for prefixes and screens.
  const configs = rules.filter(rule => rule.name === 'config');
  for (const rule of configs) {
    const path = /^(['"])(.+)\1$/.exec(rule.params)?.[2];
    const unsupportedScope = major === 3 ? configs.length > 1 : rule.parent !== root;
    if (!path || posix.normalize(path) !== expected || unsupportedScope) {
      throw new Error(
        `Unsupported @config in ${file}. Point it at "${expected}" or configure Tailwind manually and use --templates-only.`,
      );
    }
  }
  return configs.length > 0;
}

function checkTailwind4Imports(styles: Stylesheet) {
  const { file } = styles;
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

function tailwind3Directives(styles: Stylesheet, layers: string[], warnings: string[]) {
  const { rules, file, root } = styles;
  // Tailwind 3 inserts the generated selectors at the directive's location.
  // A print-only utilities block cannot style the migrated screen layout.
  if (rules.some(rule => rule.name === 'tailwind' && rule.params === 'utilities' && rule.parent !== root)) {
    throw new Error(`Unsupported @tailwind utilities in ${file}. Place the directive at the top level.`);
  }
  const directives = ['base', 'components', 'utilities'];
  const missing = directives.filter(name => !layers.includes(name)).map(name => `@tailwind ${name};`);
  if (missing.length === directives.length) return missing;
  if (missing.length) warnings.push(`Partial Tailwind setup. Review missing directives: ${missing.join(' ')}`);
  return [];
}

export function addStyles(
  styles: Stylesheet,
  major: number,
  config: string,
  warnings: string[],
  generatedConfig: boolean,
) {
  const { before, root, rules, imports } = styles;
  const expected = `../${config}`;
  const hasConfig = checkConfig(styles, major, expected);
  const layers = rules.filter(rule => rule.name === 'tailwind').map(rule => rule.params);
  if (major !== 4) {
    return insertRules(before, root, tailwind3Directives(styles, layers, warnings));
  }

  if (layers.length) {
    throw new Error('Found Tailwind 3 directives with Tailwind 4. Upgrade the stylesheet or use --templates-only.');
  }
  const lines: string[] = [];
  if (imports.length) checkTailwind4Imports(styles);
  else lines.push('@import "tailwindcss";');
  if (!hasConfig) lines.push(`@config "${expected}";`);
  if (generatedConfig && styles.prefix) lines.push(...prefixedScreens(root, warnings));
  return insertRules(before, root, lines);
}
