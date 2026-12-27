import type { Element } from 'domhandler';
import type { TailwindPrefix } from '../util/prefix';
import { loadHtml, setPrefix, templateElements } from '../util/html';
import { angularInput, unboundName } from '../util/flex-layout';
import { convertFile } from './converter';
import { maskExpressions } from './mask-expressions';

const reviewableDirective = /^(?:(?:fx|gd)[A-Z][\w-]*(?:\.[\w-]+)*|(?:ngClass|ngStyle|imgSrc)\.[\w-]+)$/;

function needsReview(element: Element, name: string, value: string) {
  const input = unboundName(angularInput(name, value));
  // Flex-Layout's ImgSrcDirective matches img[src.xs], etc. Ordinary
  // src, ngClass and ngStyle inputs don't require the library.
  return reviewableDirective.test(input) || (/^img$/i.test(element.name) && /^src\.[\w-]+$/.test(input));
}

// Inspect literal markup without evaluating inline template expressions.
// Isolate tags from surrounding JS comparisons and keep quoted < and > intact.
export function hasInlineResponsiveInputs(source: string) {
  const responsive = /(?:ngClass|ngStyle|imgSrc|src)\./;
  if (!responsive.test(source)) return false;
  const markup = source.replace(/\\[nrtf]/g, ' ').replace(/\\(["'])/g, '$1');
  // Parse each candidate separately. A TypeScript generic such as <Style>
  // must not turn later template strings into the contents of a style tag.
  const tags = /<!--[\s\S]*?-->|<[a-zA-Z][\w:-]*\s(?:[^<>"']|"[^"]*"|'[^']*')*>/g;
  for (const [tag] of markup.matchAll(tags)) {
    if (!responsive.test(tag)) continue;
    const [element] = templateElements(loadHtml(tag));
    if (!element) continue;
    if (Object.entries(element.attribs).some(([name, value]) => needsReview(element, name, value))) return true;
  }
  return false;
}

type Edit = { start: number; end: number; replacement: string };

// Keep binding expressions as template text, escaping double quotes when
// moving a single-quoted attribute.
function addedAttributes(before: Element['attribs'], after: Element['attribs']) {
  const additions: string[] = [];
  if (before.class === undefined && after.class) additions.push(`class="${after.class}"`);
  for (const [name, expression] of Object.entries(after)) {
    if (name.startsWith('[') && !(name in before)) {
      additions.push(`${name}="${expression.replace(/"/g, '&quot;')}"`);
    }
  }
  return additions.join(' ');
}

// addClasses appends to the original text, including any interpolation.
// Keep the original quote style. An unquoted class needs quotes after appending.
function appendClasses(match: RegExpExecArray, before: string, after: string): Edit | undefined {
  const [raw, whitespace] = match;
  const added = after.slice(before.length).trim();
  if (!added) return;

  const start = match.index;
  const end = start + raw.length;
  const suffix = before ? ' ' + added : added;
  if (raw.endsWith('"') || raw.endsWith("'")) {
    // Tailwind scans literal CSS quotes in grid-template-areas. Match the
    // new token to the HTML delimiter without entity-encoding any utilities.
    const replacement = raw.endsWith("'") ? suffix.replaceAll("'", '"') : suffix;
    return { start: end - 1, end: end - 1, replacement };
  }
  return { start, end, replacement: `${whitespace}class="${before}${suffix}"` };
}

// Use original offsets. A duplicate or missing attribute invalidates the entire plan.
function planTagEdits(html: string, element: Element, before: Record<string, string>, edits: Edit[]): boolean {
  const after = element.attribs;
  const removed = new Set(Object.keys(before).filter(name => !(name in after)));
  if (!removed.size && before.class === after.class) return true;
  if (element.startIndex == null) return false;

  const start = element.startIndex + 1 + element.name.length;
  const attribute = /(\s+)([^\s=/>]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/y;
  let cursor = start;
  let additions = addedAttributes(before, after);
  const seen = new Set<string>();
  while (cursor < html.length) {
    attribute.lastIndex = cursor;
    const match = attribute.exec(html);
    if (!match) break;
    const [, whitespace, name] = match;
    const end = attribute.lastIndex;
    if (seen.has(name)) return false;
    seen.add(name);

    if (removed.delete(name)) {
      edits.push({ start: cursor, end, replacement: additions ? whitespace + additions : '' });
      additions = '';
    } else if (name === 'class' && before.class !== after.class) {
      const edit = appendClasses(match, before.class, after.class);
      if (edit) edits.push(edit);
    }

    cursor = end;
  }

  // Implicit flex parents can gain a class without removing a directive.
  if (additions) edits.push({ start, end: start, replacement: ' ' + additions });
  return !removed.size && (before.class === undefined || seen.has('class'));
}

// Edits are collected in source order. Copy everything between them verbatim.
function applyEdits(html: string, edits: Edit[]) {
  let cursor = 0;
  let output = '';
  for (const { start, end, replacement } of edits) {
    output += html.slice(cursor, start) + replacement;
    cursor = end;
  }
  return output + html.slice(cursor);
}

export function transformTemplate(html: string, prefix?: TailwindPrefix): { html: string; warnings: string[] } {
  const masked = maskExpressions(html);
  if (masked === undefined) return { html, warnings: ['Unbalanced Angular expression. Template left unchanged.'] };
  const elements = templateElements(loadHtml(masked));
  if (prefix) setPrefix(elements, prefix);
  const originals = convertFile(elements);

  const warnings = new Set<string>();
  const edits: Edit[] = [];
  for (const [index, element] of elements.entries()) {
    for (const [name, value] of Object.entries(element.attribs)) {
      if (needsReview(element, name, value)) warnings.add(`Manual migration required for ${name}`);
    }
    if (!planTagEdits(html, element, originals[index], edits)) {
      return { html, warnings: ['Ambiguous attributes. Template left unchanged.'] };
    }
  }

  return { html: applyEdits(html, edits), warnings: [...warnings] };
}
