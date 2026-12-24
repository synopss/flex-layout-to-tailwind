import type { Element } from 'domhandler';
import { loadHtml, templateElements } from '../util/html';
import { convertFile } from './converter';

// Only an unquoted semicolon terminates @let. Consume escaped characters as
// pairs inside each string so \" and \\ cannot move the closing boundary.
const letDeclaration = /@let\s+[a-zA-Z_$][\w$]*\s*=(?:[^;"'`]|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)*;/;
const interpolation = /\{\{.*?\}\}/;
const block = /@(?:if|for|switch|case|defer)\s*\([^{}]*?\)\s*\{/;
const expressions = new RegExp([letDeclaration, interpolation, block].map(pattern => pattern.source).join('|'), 'gs');

// Match in one pass so delimiters inside a declaration cannot start another
// expression. Replacing only '<' keeps every edit aligned with the source.
function maskExpressions(html: string): string {
  return html.replace(expressions, expression => expression.replace(/</g, ' '));
}

const directive = /^(?:\[|bind-)?(?:(?:fx|gd)[A-Z][\w-]*(?:\.[\w-]+)*|(?:ngClass|ngStyle|imgSrc)\.[\w-]+)\]?$/;

type Edit = { start: number; end: number; replacement: string };

// Replay only attribute removals and class
// additions against the source, preserving all other Angular markup verbatim.
function editTag(html: string, element: Element, before: Record<string, string>, edits: Edit[]): boolean {
  const after = element.attribs;
  const removed = new Set(Object.keys(before).filter(name => !(name in after)));
  if (!removed.size && before.class === after.class) return true;
  if (element.startIndex == null) return false;

  const start = element.startIndex + 1 + element.name.length;
  const attribute = /(\s+)([^\s=/>]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/y;
  let cursor = start;
  let needsClass = before.class === undefined && !!after.class;
  const seen = new Set<string>();
  while (cursor < html.length) {
    attribute.lastIndex = cursor;
    const match = attribute.exec(html);
    if (!match) break;
    const [raw, whitespace, name] = match;
    const end = attribute.lastIndex;
    if (seen.has(name)) return false;
    seen.add(name);
    if (removed.delete(name)) {
      edits.push({ start: cursor, end, replacement: needsClass ? `${whitespace}class="${after.class}"` : '' });
      needsClass = false;
    } else if (name === 'class' && before.class !== after.class) {
      const existing = new Set(before.class.split(/\s+/));
      const added = after.class
        .split(/\s+/)
        .filter(token => token && !existing.has(token))
        .join(' ');
      if (added) {
        const last = raw.at(-1);
        if (last === '"' || last === "'") {
          edits.push({ start: end - 1, end: end - 1, replacement: (before.class ? ' ' : '') + added });
        } else {
          const value = before.class ? `${before.class} ${added}` : added;
          edits.push({ start: cursor, end, replacement: `${whitespace}class="${value}"` });
        }
      }
    }
    cursor = end;
  }

  // Grid gaps also add padding to children that have no directives.
  if (needsClass) edits.push({ start, end: start, replacement: ` class="${after.class}"` });
  return !removed.size && (before.class === undefined || seen.has('class'));
}

export function transformTemplate(html: string): { html: string; warnings: string[] } {
  const elements = templateElements(loadHtml(maskExpressions(html)));
  const originals = elements.map(element => ({ ...element.attribs }));
  convertFile(elements);

  const warnings = new Set<string>();
  const edits: Edit[] = [];
  for (const [index, element] of elements.entries()) {
    for (const name of Object.keys(element.attribs)) {
      if (directive.test(name)) warnings.add(`Manual migration required for ${name}`);
    }
    if (!editTag(html, element, originals[index], edits)) {
      return { html, warnings: ['Ambiguous attributes. Template left unchanged.'] };
    }
  }

  let cursor = 0;
  let output = '';
  for (const { start, end, replacement } of edits) {
    output += html.slice(cursor, start) + replacement;
    cursor = end;
  }
  return { html: output + html.slice(cursor), warnings: [...warnings] };
}
