import type { Element } from 'domhandler';
import type { TailwindPrefix } from '../util/prefix';
import { loadHtml, setPrefix, templateElements } from '../util/html';
import { angularInput } from '../util/flex-layout';
import { convertFile } from './converter';
import { maskExpressions } from './mask-expressions';

const directive = /^(?:\[|bind-)?(?:(?:fx|gd)[A-Z][\w-]*(?:\.[\w-]+)*|(?:ngClass|ngStyle|imgSrc)\.[\w-]+)\]?$/;

type Edit = { start: number; end: number; replacement: string };

// Replay attribute changes against the original source. Keep binding expressions
// as template text, escaping double quotes when moving a single-quoted attribute.
function editTag(html: string, element: Element, before: Record<string, string>, edits: Edit[]): boolean {
  const after = element.attribs;
  const removed = new Set(Object.keys(before).filter(name => !(name in after)));
  if (!removed.size && before.class === after.class) return true;
  if (element.startIndex == null) return false;

  const start = element.startIndex + 1 + element.name.length;
  const attribute = /(\s+)([^\s=/>]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/y;
  let cursor = start;
  const additions: string[] = [];
  if (before.class === undefined && after.class) additions.push(`class="${after.class}"`);
  for (const [name, expression] of Object.entries(after)) {
    if (name.startsWith('[') && !(name in before)) {
      additions.push(`${name}="${expression.replace(/"/g, '&quot;')}"`);
    }
  }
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
      edits.push({ start: cursor, end, replacement: additions.length ? whitespace + additions.join(' ') : '' });
      additions.length = 0;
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
  if (additions.length) edits.push({ start, end: start, replacement: ' ' + additions.join(' ') });
  return !removed.size && (before.class === undefined || seen.has('class'));
}

export function transformTemplate(html: string, prefix?: TailwindPrefix): { html: string; warnings: string[] } {
  const masked = maskExpressions(html);
  if (masked === undefined) return { html, warnings: ['Unbalanced Angular expression. Template left unchanged.'] };
  const elements = templateElements(loadHtml(masked));
  if (prefix) setPrefix(elements, prefix);
  const originals = elements.map(element => ({ ...element.attribs }));
  convertFile(elements);

  const warnings = new Set<string>();
  const edits: Edit[] = [];
  for (const [index, element] of elements.entries()) {
    for (const name of Object.keys(element.attribs)) {
      if (directive.test(angularInput(name, element.attribs[name])))
        warnings.add(`Manual migration required for ${name}`);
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
