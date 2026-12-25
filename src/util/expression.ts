const closing: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

// A semicolon, closing parenthesis or interpolation delimiter is meaningful
// only outside strings and at the outermost level of the expression.
export function expressionEnd(html: string, start: number, delimiter: string): number | undefined {
  const stack: string[] = [];
  let quote = '';
  let comment = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (html.startsWith('</', i)) {
      // Unclosed interpolation in disabled text must not swallow a live sibling.
      return undefined;
    } else if (delimiter === '}}' && (comment || html.startsWith('//', i))) {
      comment = true;
      if (html.startsWith(delimiter, i)) return i + delimiter.length;
    } else if (c === '"' || c === "'" || c === '`') {
      quote = c;
    } else if (!stack.length && html.startsWith(delimiter, i)) {
      return i + delimiter.length;
    } else if (closing[c]) {
      stack.push(closing[c]);
    } else if (')]}'.includes(c) && stack.pop() !== c) {
      return undefined;
    }
  }
}
