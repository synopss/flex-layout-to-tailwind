import { type Document, type Element, isTag } from 'domhandler';
import { parseDocument } from 'htmlparser2';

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
    if (token) tokens.add(token);
  }
  tokens.delete('');
  element.attribs.class = [...tokens].join(' ');
}

export function parentClasses(element: Element): string[] {
  const parent = element.parent;
  return parent && isTag(parent) ? parent.attribs.class?.split(/\s+/) ?? [] : [];
}
