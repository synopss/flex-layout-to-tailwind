import { type Element, isTag, isText } from 'domhandler';
import { displayUtility } from './layout-conflicts';
import { angularInput, isGridItem } from '../util/flex-layout';
import { SCREEN_ALIASES } from '../util/breakpoint';
import { addClasses, decodedValue, layoutUtility, normalizedStyle, renderedParent } from '../util/html';
import { utilityName } from '../util/tailwind';

const sizingOrOffset = /^(?:\[|bind-)?fxFlex(?:Offset)?(?:\.([\w-]+))?\]?$/;
const layoutInput = /^(?:\[|bind-)?fxLayout(?:Align)?(?:\.|\]|$)/;
const gapInput = /^(?:\[|bind-)?fxLayoutGap(?:\.|\]|$)/;
const outlet = /^(?:\*|\[|bind-)?(?:ngTemplateOutlet|ngIfElse|ngIfThen)\]?$/;
const gapChild = /^(?:\[|bind-)?fx(?:Hide|Show|FlexOrder)(?:\.|\]|$)/;

function inputs(attrs: Element['attribs']) {
  return Object.entries(attrs).map(([name, value]) => angularInput(name, value));
}

function controlsParentDisplay(name: string) {
  if (isGridItem(name)) return false;
  const gridOrVisibility = /^(?:\[|bind-)?(?:gd[A-Z]|hidden|ngClass|ngStyle)/;
  const classOrStyleBinding = /^(?:\[|bind-)(?:attr\.)?(?:class|className|style)(?:\.|\]|$)/;
  return gridOrVisibility.test(name) || classOrStyleBinding.test(name);
}

// Angular's default addFlexToParent supplies display:flex on a plain parent.
// A dynamic host may not always be a flex container.
function displayMode(parent: Element, attrs: Element['attribs'], names: string[]) {
  const explicit = 'fxLayout' in attrs || 'fxLayoutAlign' in attrs;
  if (parent.name === 'ng-template' || names.some(controlsParentDisplay)) return 'manual';
  if (!explicit && names.some(name => /^(?:\[|bind-)?fx(?:Hide|Show)/.test(name))) return 'manual';

  const classes = decodedValue(attrs.class ?? '');
  const style = normalizedStyle(attrs.style ?? '');
  if (
    classes.includes('{{') ||
    style.includes('{{') ||
    /(?:^|;)\s*(?:display|flex-flow|flex-direction|flex-wrap)\s*:/i.test(style)
  ) {
    return 'manual';
  }
  const directions = new Set<string>();
  const wraps = new Set<string>();
  let hasFlexDisplay = explicit;
  for (const token of classes.split(/\s+/)) {
    const name = layoutUtility(parent, token);
    // parentLayouts can resolve a single static direction and wrap mode.
    // Unknown or competing CSS can otherwise put the child's cap on the wrong axis.
    if (/\[flex-(?:direction|flow|wrap):/.test(token)) return 'manual';
    if (/(?:^|:)!?flex-(?:row|col)(?:-reverse)?!?$/.test(name)) directions.add(name);
    if (/(?:^|:)!?flex-(?:wrap|wrap-reverse|nowrap)!?$/.test(name)) wraps.add(name);
    // With no layout directive, the child writes display:flex inline even
    // when an inline-flex class would otherwise shrink the parent to fit.
    if (name === 'flex' || (explicit && name === 'inline-flex')) hasFlexDisplay = true;
    else if (token.includes('[display:') || displayUtility.test(utilityName(name))) return 'manual';
  }
  if (directions.size > 1 || wraps.size > 1 || [...directions, ...wraps].some(token => /[:!]/.test(token))) {
    return 'manual';
  }
  return hasFlexDisplay ? 'explicit' : 'implicit';
}

type Dependency = { item: Element; key: string; breakpoint?: string };

function isConditionallyRendered(item: Element, parent: Element, checkedAncestors: Set<Element>) {
  for (let node = item; node !== parent; ) {
    if (node.name === 'ng-template' || Object.keys(node.attribs).some(name => name.startsWith('*'))) return true;
    if (!node.parent || !isTag(node.parent)) break;
    node = node.parent;
    if (checkedAncestors.has(node)) continue;
    if (node.children.some(child => isText(child) && /@(?:if|for|switch|defer)\b/.test(child.data))) return true;
    checkedAncestors.add(node);
  }
  return false;
}

// Read dependencies from the original tags before deciding which edits to keep.
function collectDependencies(elements: Element[], originals: Element['attribs'][]) {
  const children = new Map<Element, Dependency[]>();
  const gapChildren = new Map<Element, Set<Element>>();
  const preserve = new Set<Element>();

  for (const [index, element] of elements.entries()) {
    const attrs = originals[index];
    for (const [key, value] of Object.entries(attrs)) {
      const name = angularInput(key, value);
      const isOutlet = outlet.test(name) || (name === '*ngIf' && /\b(?:then|else)\s+/.test(value));
      const affectsGap = gapChild.test(name);
      const match = sizingOrOffset.exec(name);
      if (!isOutlet && !affectsGap && !match) continue;

      const parent = renderedParent(element);
      if (!parent) continue;

      // An outlet may render a different template at runtime.
      if (isOutlet) preserve.add(parent);
      if (affectsGap) {
        const siblings = gapChildren.get(parent) ?? new Set<Element>();
        siblings.add(element);
        gapChildren.set(parent, siblings);
      }

      if (!match) continue;
      const items = children.get(parent) ?? [];
      items.push({ item: element, key, breakpoint: match[1] });
      children.set(parent, items);
    }
  }
  return { children, gapChildren, preserve };
}

function lacksResponsiveLayout(attrs: Element['attribs'], breakpoint?: string) {
  if (!breakpoint) return false;
  return Object.values(SCREEN_ALIASES).some(
    (aliases: readonly string[]) =>
      aliases.includes(breakpoint) &&
      !aliases.some(alias => `fxLayout.${alias}` in attrs || `fxLayoutAlign.${alias}` in attrs),
  );
}

type LayoutDependencies = ReturnType<typeof collectDependencies>;

// Traverse from the leaves up so an unresolved child can keep its parent
// layout, including when that parent is itself a flex item. A surviving
// FlexDirective can otherwise freeze a responsive CSS direction inline.
function resolveParentDisplays(elements: Element[], originals: Element['attribs'][], dependencies: LayoutDependencies) {
  const { children, preserve } = dependencies;
  const checkedAncestors = new Set<Element>();

  for (let index = elements.length - 1; index >= 0; index--) {
    const element = elements[index];
    const attrs = originals[index];
    const items = children.get(element);
    if (!items) continue;

    const names = inputs(attrs);
    const converted = items.filter(({ item, key }) => !preserve.has(item) && !(key in item.attribs));
    const layoutRemains = inputs(element.attribs).some(name => layoutInput.test(name));
    const childNeedsOriginalLayout = converted.length !== items.length && names.some(name => layoutInput.test(name));
    if (layoutRemains || childNeedsOriginalLayout) {
      preserve.add(element);
      continue;
    }

    const mode = displayMode(element, attrs, names);
    if (mode === 'explicit') continue;
    if (mode === 'manual' || items.some(({ item }) => isConditionallyRendered(item, element, checkedAncestors))) {
      preserve.add(element);
      continue;
    }
    if (converted.some(({ breakpoint }) => !breakpoint)) {
      addClasses(element, 'flex');
      continue;
    }

    // A responsive child can leave inline display:flex in place even after
    // its breakpoint stops matching. A variant alone cannot express this.
    if (converted.some(({ breakpoint }) => lacksResponsiveLayout(attrs, breakpoint))) {
      preserve.add(element);
    }
  }
}

// Walk top-down so restored layouts also keep their dependent children.
// Angular visibility updates notify the parent's gap directive. Removing
// only the visibility directive would leave stale margins after a toggle.
function restoreDependentInputs(
  elements: Element[],
  originals: Element['attribs'][],
  dependencies: LayoutDependencies,
) {
  const { children, gapChildren, preserve } = dependencies;
  for (const [index, element] of elements.entries()) {
    if (preserve.has(element)) {
      element.attribs = originals[index];
      for (const { item } of children.get(element) ?? []) preserve.add(item);
    }
    const dependents = gapChildren.get(element);
    if (dependents && (element.name === 'ng-template' || inputs(element.attribs).some(name => gapInput.test(name)))) {
      for (const item of dependents) preserve.add(item);
    }
  }
}

export function reconcileParents(elements: Element[], originals: Element['attribs'][]) {
  const dependencies = collectDependencies(elements, originals);
  resolveParentDisplays(elements, originals, dependencies);
  restoreDependentInputs(elements, originals, dependencies);
}
