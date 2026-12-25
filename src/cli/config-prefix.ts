export function rejectPrefix(file: string, reason: string): never {
  throw new Error(`Unsupported Tailwind prefix in ${file}. ${reason} Resolve the prefix before migrating.`);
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
      if (match[1] || assignment.test(source.slice(start))) {
        rejectPrefix(config, 'Set the prefix directly in the exported config object.');
      }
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

function maskConfig(contents: string) {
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
  return masked.replace(/\bmodule\s*\[\s*"exports"\s*\]/g, 'module.exports');
}

function exportedConfig(config: string, source: string) {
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
  return object;
}

export function configPrefix(config: string, contents: string) {
  const object = exportedConfig(config, maskConfig(contents));
  if (!object) return;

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

  if (unresolvedOverride) {
    rejectPrefix(config, 'A spread or computed key may override the prefix. Set the prefix last.');
  }
  return prefix;
}
