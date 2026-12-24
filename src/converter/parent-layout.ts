import { type Element, isTag, isText } from 'domhandler';
import { displayUtility } from './extended/show-hide';
import { angularInput } from '../util/flex-layout';
import { addClasses, layoutUtility, renderedParent } from '../util/html';

const owner = /^(?:\[|bind-)?fxFlex(?:Offset)?(?:\.([\w-]+))?\]?$/;
const layout = /^(?:\[|bind-)?fxLayout(?:Align)?(?:\.|\]|$)/;

function inputs(attrs: Element['attribs']) {
  return Object.entries(attrs).map(([name, value]) => angularInput(name, value));
}

// Angular's default addFlexToParent supplies display:flex on a plain parent.
// Do not force a permanent display on a grid, a visibility-controlled host,
// or an element whose layout is selected at runtime.
function displayMode(parent: Element, attrs: Element['attribs'], names: string[]) {
  const explicit = 'fxLayout' in attrs || 'fxLayoutAlign' in attrs;
  if (
    parent.name === 'ng-template' ||
    (!explicit && names.some(name => /^(?:\[|bind-)?fx(?:Hide|Show)/.test(name))) ||
    names.some(name =>
      /^(?:\[|bind-)?(?:gd[A-Z]|hidden|ngClass|ngStyle)|^(?:\[|bind-)(?:attr\.)?(?:class|style)(?:\.|\]|$)/.test(name),
    )
  )
    return 'manual';
  const { style = '', class: classes = '' } = attrs;
  if (
    classes.includes('{{') ||
    style.includes('{{') ||
    /(?:^|;)\s*(?:display|flex-flow|flex-direction|flex-wrap)\s*:/i.test(style)
  )
    return 'manual';
  let display = explicit ? 'explicit' : 'implicit';
  for (const token of classes.split(/\s+/)) {
    const name = layoutUtility(parent, token);
    if (name === 'flex' || name === 'inline-flex') display = 'explicit';
    else if (
      name.includes('[display:') ||
      displayUtility.test(name.slice(name.lastIndexOf(':') + 1).replace(/^!|!$/g, ''))
    )
      return 'manual';
  }
  return display;
}

type Dependency = { item: Element; key: string; breakpoint?: string };

function conditional(item: Element, parent: Element, checked: Set<Element>) {
  for (let node = item; node !== parent; ) {
    if (Object.keys(node.attribs).some(name => name.startsWith('*'))) return true;
    if (!node.parent || !isTag(node.parent)) break;
    node = node.parent;
    if (checked.has(node)) continue;
    if (node.children.some(child => isText(child) && /@(?:if|for|switch|defer)\b/.test(child.data))) return true;
    checked.add(node);
  }
  return false;
}

// Traverse from the leaves up so an unresolved child can keep its parent
// layout, including when that parent is itself a flex item. A surviving
// FlexDirective can otherwise freeze a responsive CSS direction inline.
export function reconcileParents(elements: Element[], originals: Element['attribs'][]) {
  const children = new Map<Element, Dependency[]>();
  const preserve = new Set<Element>();
  const checked = new Set<Element>();
  for (let index = elements.length - 1; index >= 0; index--) {
    const element = elements[index];
    const attrs = originals[index];
    for (const [key, value] of Object.entries(attrs)) {
      const match = owner.exec(angularInput(key, value));
      if (!match) continue;
      const parent = renderedParent(element);
      if (!parent) continue;
      const items = children.get(parent) ?? [];
      items.push({ item: element, key, breakpoint: match[1] });
      children.set(parent, items);
    }

    const items = children.get(element);
    if (!items) continue;
    const names = inputs(attrs);
    const converted = items.filter(({ item, key }) => !preserve.has(item) && !(key in item.attribs));
    if (
      inputs(element.attribs).some(name => layout.test(name)) ||
      (converted.length !== items.length && names.some(name => layout.test(name)))
    ) {
      preserve.add(element);
      continue;
    }
    const mode = displayMode(element, attrs, names);
    if (mode === 'explicit') continue;
    if (mode === 'manual' || items.some(({ item }) => conditional(item, element, checked))) {
      preserve.add(element);
      continue;
    }
    if (converted.some(({ breakpoint }) => !breakpoint)) {
      addClasses(element, 'flex');
      continue;
    }
    const breakpoints = new Set(converted.map(({ breakpoint }) => breakpoint).reverse());
    for (const breakpoint of breakpoints) {
      if (!(`fxLayout.${breakpoint}` in attrs)) addClasses(element, `${breakpoint}:flex`);
    }
  }

  // Restore only the connected sizing and offset groups. Siblings with
  // independent directives can still migrate.
  for (const [index, element] of elements.entries()) {
    if (!preserve.has(element)) continue;
    element.attribs = originals[index];
    for (const { item } of children.get(element) ?? []) preserve.add(item);
  }
}
