import { blockCondition, blockOpening, expressionEnd, letDeclaration } from '../util/expression';

function expressionDelimiter(opening: string) {
  if (opening === '{{') return '}}';
  if (opening.startsWith('@let')) return ';';
  return ')';
}

// A quoted attribute can contain '>' or Angular syntax. Consume the entire
// opening tag before looking for expressions in the following text.
const openingTag = /<([a-zA-Z][\w:-]*)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/;
const templateToken = [
  '<!--',
  openingTag.source,
  blockOpening.source,
  /\{\{/.source,
  letDeclaration.source,
  blockCondition.source,
].join('|');

// Recognize Angular expressions only in template text. Consume tags including
// their quoted attributes, HTML comments and raw text before looking for the
// next opener. Keep UTF-16 offsets intact for edits against the original HTML.
export function maskExpressions(html: string): string | undefined {
  if (!html.includes('@') && !html.includes('{{')) return html;

  const token = new RegExp(templateToken, 'g');
  let masked = '';
  let cursor = 0;
  let match;
  while ((match = token.exec(html))) {
    const [opening, tag] = match;
    if (opening === '<!--') {
      const end = html.indexOf('-->', token.lastIndex);
      if (end === -1) break;
      token.lastIndex = end + 3;
      continue;
    }
    if (tag) {
      if (!/^(script|style|textarea|title)$/i.test(tag) || opening.endsWith('/>')) continue;
      const close = new RegExp(`</${tag}\\s*>`, 'gi');
      close.lastIndex = token.lastIndex;
      if (!close.test(html)) break;
      token.lastIndex = close.lastIndex;
      continue;
    }

    // The brace belongs to the block even when followed directly by {{.
    if (opening.startsWith('@') && opening.endsWith('{')) continue;
    const delimiter = expressionDelimiter(opening);
    const end = expressionEnd(html, token.lastIndex, delimiter);
    if (end === undefined) return undefined;
    masked += html.slice(cursor, match.index) + html.slice(match.index, end).replace(/</g, ' ');
    cursor = end;
    token.lastIndex = end;
    if (delimiter === ')') {
      while (/\s/.test(html[token.lastIndex] ?? '')) token.lastIndex++;
      if (html[token.lastIndex] === '{') token.lastIndex++;
    }
  }
  return masked + html.slice(cursor);
}
