// Both HTML masking and gap analysis must recognize the same Angular syntax.
// @else { opens a block directly. @else if (...) has an expression first.
export const blockOpening = /@(?:else|empty|default|defer|placeholder|loading|error)\s*\{/;
export const blockCondition = /@(?:if|else\s+if|for|switch|case|defer|placeholder|loading)\s*\(/;
export const letDeclaration = /@let\s+[a-zA-Z_$][\w$]*\s*=/;

const closing: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

// A semicolon, closing parenthesis or interpolation delimiter is meaningful
// only outside strings and at the outermost level of the expression.
export function expressionEnd(html: string, start: number, delimiter: string): number | undefined {
  const stack: string[] = [];
  let quote = '';
  let inInterpolationComment = false;
  for (let i = start; i < html.length; i++) {
    const char = html[i];
    if (quote) {
      if (char === '\\') i++;
      else if (char === quote) quote = '';
    } else if (html.startsWith('</', i)) {
      // Unclosed interpolation in disabled text must not swallow a live sibling.
      return undefined;
    } else if (delimiter === '}}' && (inInterpolationComment || html.startsWith('//', i))) {
      inInterpolationComment = true;
      if (html.startsWith(delimiter, i)) return i + delimiter.length;
    } else if (char === '"' || char === "'" || char === '`') {
      quote = char;
    } else if (!stack.length && html.startsWith(delimiter, i)) {
      return i + delimiter.length;
    } else if (closing[char]) {
      stack.push(closing[char]);
    } else if (')]}'.includes(char) && stack.pop() !== char) {
      return undefined;
    }
  }
}
