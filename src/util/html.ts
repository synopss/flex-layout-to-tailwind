import { type Document, type Element, isTag } from 'domhandler';
import { parseDocument } from 'htmlparser2';
import { prefixUtility, type TailwindPrefix } from './prefix';

// Grid gaps can add utilities to a child before its own directives run.
const prefixes = new WeakMap<Element, TailwindPrefix>();

export function setPrefix(elements: Element[], prefix: TailwindPrefix) {
  for (const element of elements) prefixes.set(element, prefix);
}

export function utility(element: Element, token: string) {
  return prefixUtility(token, prefixes.get(element));
}

export function addBinding(element: Element, name: string, expression: string) {
  const binding = name.replace(/^\[class\.(.+)\]$/, (_, token) => `[class.${utility(element, token)}]`);
  element.attribs[binding] = expression;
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
    if (
      !node ||
      !isTag(node) ||
      /^(script|style|textarea|title)$/i.test(node.name) ||
      'ngNonBindable' in node.attribs
    ) {
      continue;
    }
    elements.push(node);
    for (let i = node.children.length - 1; i >= 0; i--) {
      pending.push(node.children[i]);
    }
  }
  return elements;
}

export function addClasses(element: Element, classes: string) {
  const tokens = new Set((element.attribs.class ?? '').split(/\s+/));
  for (const token of classes.split(/\s+/)) {
    if (token) tokens.add(utility(element, token));
  }
  tokens.delete('');
  element.attribs.class = [...tokens].join(' ');
}

export function parentClasses(element: Element): string[] {
  let parent = element.parent;
  // ng-container does not create an element in the rendered DOM.
  while (parent && isTag(parent) && parent.name === 'ng-container') parent = parent.parent;
  if (!parent || !isTag(parent)) return [];
  return (parent.attribs.class ?? '').split(/\s+/).map(token => layoutUtility(parent, token));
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
