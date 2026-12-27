import { type Document, type Element, isTag } from 'domhandler';
import { DomUtils, parseDocument } from 'htmlparser2';
import { angularInput } from './flex-layout';
import { expressionEnd } from './expression';
import { prefixUtility, type TailwindPrefix } from './prefix';

const prefixes = new WeakMap<Element, TailwindPrefix>();

export function setPrefix(elements: Element[], prefix: TailwindPrefix) {
  for (const element of elements) prefixes.set(element, prefix);
}

export function utility(element: Element, token: string) {
  return prefixUtility(token, prefixes.get(element));
}

// Only grouped sizing and grid projections generate [class]. Their finite
// alternatives cannot override independent order, alignment or offset styles.
const projectedClasses = new WeakSet<Element>();

export function hasProjectedClasses(element: Element) {
  return projectedClasses.has(element);
}

export function addBinding(element: Element, name: string, expression: string) {
  if (name === '[class]') projectedClasses.add(element);
  const binding = name.replace(/^\[class\.(.+)\]$/, (_, token) => `[class.${utility(element, token)}]`);
  element.attribs[binding] = expression;
}

// Decode for comparisons only. Attribute edits still use the original text.
export function decodedValue(raw: string) {
  return raw.includes('&') ? DomUtils.textContent(parseDocument(raw.replaceAll('<', '&lt;'))) : raw;
}

export function normalizedStyle(raw: string): string {
  return decodedValue(raw).replace(/\/\*[\s\S]*?\*\//g, ' ');
}

// Keep the spelling of each property. Sizing and spacing use different case comparisons.
export function styleProperties(style: string): string[] {
  return style.split(';').map(declaration => declaration.split(':', 1)[0].trim());
}

export function loadHtml(html: string): Document {
  return parseDocument(html, {
    recognizeSelfClosing: true,
    decodeEntities: false,
    lowerCaseAttributeNames: false,
    lowerCaseTags: false,
    withStartIndices: true,
  });
}

// Parent layout classes must be available before processing child directives.
export function templateElements(document: Document): Element[] {
  const pending = document.children.slice().reverse();
  const elements: Element[] = [];
  while (pending.length) {
    const node = pending.pop();
    if (!node || !isTag(node)) continue;
    if (/^(script|style|textarea|title)$/i.test(node.name) || 'ngNonBindable' in node.attribs) continue;
    elements.push(node);
    for (let i = node.children.length - 1; i >= 0; i--) {
      pending.push(node.children[i]);
    }
  }
  return elements;
}

// A token inside a conditional string, or joined to an interpolation,
// is not guaranteed to be present at runtime.
function staticClasses(value: string) {
  let cursor = 0;
  let literal = '';
  while (cursor < value.length) {
    const start = value.indexOf('{{', cursor);
    if (start === -1) break;
    const end = expressionEnd(value, start + 2, '}}');
    if (!end) return [];
    literal += value.slice(cursor, start) + '{{}}';
    cursor = end;
  }
  return (literal + value.slice(cursor)).split(/\s+/).filter(token => token && !token.includes('{{'));
}

export function addClasses(element: Element, classes: string) {
  const original = element.attribs.class ?? '';
  const existing = new Set(staticClasses(original));
  const added = new Set<string>();
  for (const token of classes.split(/\s+/)) {
    if (!token) continue;
    const name = utility(element, token);
    if (!existing.has(name)) added.add(name);
  }
  if (added.size) element.attribs.class = [original, ...added].filter(Boolean).join(' ');
}

// Structural directives insert their view here. A plain template reference
// can be instantiated elsewhere, so its physical parent is unknown.
function structuralTemplate(element: Element) {
  return (
    element.name === 'ng-template' &&
    Object.entries(element.attribs).some(([key, value]) =>
      /^(?:\[|bind-)?ng(?:If|For|ForOf|SwitchCase|SwitchDefault)\]?$/.test(angularInput(key, value)),
    )
  );
}

export function renderedParent(element: Element): Element | undefined {
  let parent = element.parent;
  while (parent && isTag(parent) && (parent.name === 'ng-container' || structuralTemplate(parent))) {
    parent = parent.parent;
  }
  return parent && isTag(parent) ? parent : undefined;
}

export function parentClasses(element: Element): string[] {
  const parent = renderedParent(element);
  if (!parent) return [];
  return staticClasses(decodedValue(parent.attribs.class ?? '')).map(token => layoutUtility(parent, token));
}

// Normalize simple display, order and layout tokens for dependency checks.
// Preserve the original attribute and all variant prefixes in the source.
export function layoutUtility(element: Element, token: string): string {
  const setting = prefixes.get(element);
  if (!setting) return token;
  const { major, prefix } = setting;
  if (major === 4) return token.startsWith(prefix + ':') ? token.slice(prefix.length + 1) : '';
  let start = token.lastIndexOf(':') + 1;
  if (token[start] === '!') start++;
  if (token[start] === '-') start++;
  if (!token.startsWith(prefix, start)) return '';
  return token.slice(0, start) + token.slice(start + prefix.length);
}

// A Tailwind 3 arbitrary property can apply even without the project prefix.
export function conflictUtility(element: Element, token: string): string {
  return layoutUtility(element, token) || (utility(element, token) === token ? token : '');
}
