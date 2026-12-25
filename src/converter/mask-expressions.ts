import { expressionEnd } from '../util/expression';

// Recognize Angular expressions only in template text. Consume tags including
// their quoted attributes, HTML comments and raw text before looking for the
// next opener. Keep UTF-16 offsets intact for edits against the original HTML.
export function maskExpressions(html: string): string | undefined {
  if (!html.includes('@') && !html.includes('{{')) return html;

  const token =
    /<!--|<([a-zA-Z][\w:-]*)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>|@(?:else|empty|default|defer|placeholder|loading|error)\s*\{|\{\{|@let\s+[a-zA-Z_$][\w$]*\s*=|@(?:if|else\s+if|for|switch|case|defer|placeholder|loading)\s*\(/g;
  let masked = '';
  let cursor = 0;
  let match;
  while ((match = token.exec(html))) {
    const [opening, tag] = match;
    if (opening === '<!--') {
      const end = html.indexOf('-->', token.lastIndex);
      if (end === -1) break;
      token.lastIndex = end + 3;
    } else if (tag) {
      if (/^(script|style|textarea|title)$/i.test(tag) && !opening.endsWith('/>')) {
        const close = new RegExp(`</${tag}\\s*>`, 'gi');
        close.lastIndex = token.lastIndex;
        if (!close.test(html)) break;
        token.lastIndex = close.lastIndex;
      }
    } else if (opening.startsWith('@') && opening.endsWith('{')) {
      // The brace belongs to the block even when followed directly by {{.
      continue;
    } else {
      const delimiter = opening === '{{' ? '}}' : opening.startsWith('@let') ? ';' : ')';
      const end = expressionEnd(html, token.lastIndex, delimiter);
      if (end === undefined) return undefined;
      masked += html.slice(cursor, match.index) + html.slice(match.index, end).replace(/</g, ' ');
      cursor = token.lastIndex = end;
      if (delimiter === ')') {
        while (/\s/.test(html[token.lastIndex] ?? '')) token.lastIndex++;
        if (html[token.lastIndex] === '{') token.lastIndex++;
      }
    }
  }
  return masked + html.slice(cursor);
}
