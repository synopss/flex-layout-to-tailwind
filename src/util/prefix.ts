export type TailwindPrefix = { major: 3 | 4; prefix: string };

/** Prefix a generated utility, leaving the user's existing classes untouched. */
export function prefixUtility(token: string, setting?: TailwindPrefix): string {
  if (!setting?.prefix || !token) return token;
  if (setting.major === 4) return `${setting.prefix}:${token}`;

  // In v3 the prefix follows all variants and the important/negative modifiers.
  // Colons inside arbitrary variants and arbitrary values are part of the value.
  let start = 0;
  let depth = 0;
  for (let i = 0; i < token.length; i++) {
    const char = token[i];
    if (char === '\\') i++;
    else if (char === '[' || char === '(') depth++;
    else if (char === ']' || char === ')') depth--;
    else if (char === ':' && !depth) start = i + 1;
  }
  if (token[start] === '!') start++;
  if (token[start] === '-') start++;
  // Tailwind 3 emits arbitrary properties only without a prefix.
  if (token[start] === '[') return token;
  return token.slice(0, start) + setting.prefix + token.slice(start);
}
