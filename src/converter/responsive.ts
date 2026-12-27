import type { Element } from 'domhandler';
import { Breakpoint, FLEX_LAYOUT_BREAKPOINTS, SCREEN_ALIASES, flexLayoutAttribute } from '../util/breakpoint';
import {
  angularInput,
  unboundName,
  DirectiveGroup,
  DirectiveGroups,
  FLEX_LAYOUT_ATTRIBUTES,
  type FlexLayoutAttribute,
  groupDirectives,
  gridContainers,
} from '../util/flex-layout';
import { parentClasses } from '../util/html';
import { TAILWIND_LAYOUT_VALUES } from '../util/tailwind';
import { preserveSizing } from './bindings';
import { needsManualGridDisplay } from './grid';
import { isLiteral } from './literals';
import { preserveStyleConflicts } from './style-conflicts';

export type ParentLayout = { direction?: string; wrap?: boolean };
export type ParentLayouts = Map<Breakpoint | undefined, ParentLayout>;

function parentLayouts(element: Element) {
  const layouts: ParentLayouts = new Map();
  for (const token of parentClasses(element)) {
    const [prefix, value = prefix] = token.split(':');
    const breakpoint = FLEX_LAYOUT_BREAKPOINTS.find(name => name === prefix);
    if (token !== value && !breakpoint) continue;
    const layout = layouts.get(breakpoint) ?? {};
    if (TAILWIND_LAYOUT_VALUES.includes(value)) layout.direction = value;
    else if (['flex-wrap', 'flex-wrap-reverse', 'flex-nowrap'].includes(value)) layout.wrap = value !== 'flex-nowrap';
    else continue;
    layouts.set(breakpoint, layout);
  }
  return layouts;
}

const sizingInputs = ['fxFlex', 'fxGrow', 'fxShrink'] as const;
const displayInputs = ['fxLayout', 'fxLayoutAlign', 'fxLayoutGap', 'fxShow', 'fxHide', ...gridContainers] as const;

function unsupportedInputs(element: Element, groups: DirectiveGroups) {
  const manual = new Set<FlexLayoutAttribute>();
  for (const [key, value] of Object.entries(element.attribs)) {
    const input = angularInput(key, value);
    const plain = unboundName(input);
    const [name, alias] = plain.split('.', 2);
    if (name === 'gdInline') {
      manual.add('gdColumns');
      continue;
    }
    const directive = FLEX_LAYOUT_ATTRIBUTES.find(attribute => attribute === name);
    if (!directive) continue;
    const breakpoint = FLEX_LAYOUT_BREAKPOINTS.find(candidate => candidate === alias);
    const literal = groups.get(breakpoint)?.[directive];
    if (
      input !== flexLayoutAttribute(directive, breakpoint) ||
      literal === undefined ||
      !isLiteral(directive, literal)
    ) {
      manual.add(directive);
    }
  }
  return manual;
}

function hasDisplayConflict(groups: DirectiveGroups) {
  const values = [...groups.values()];
  // Both inputs target the same alias. The winner depends on Angular's input order.
  if (values.some(group => group.fxShow !== undefined && group.fxHide !== undefined)) return true;

  // Grid and visibility both write inline display. Either can win after a resize.
  const hasGrid = values.some(group => gridContainers.some(name => group[name] !== undefined));
  if (!hasGrid) return false;
  const hasVisibility = values.some(group => group.fxShow !== undefined || group.fxHide !== undefined);
  return hasVisibility || needsManualGridDisplay(groups);
}

// A retained input can override a migrated breakpoint with inline styles.
// Keep every alias of related inputs together, including the direction used for gaps.
function preserveDependencies(element: Element, groups: DirectiveGroups) {
  preserveStyleConflicts(element, groups);
  const manual = unsupportedInputs(element, groups);
  const hasFlex = [...groups.values()].some(group => group.fxFlex !== undefined);
  if (sizingInputs.some(name => manual.has(name)) || (hasFlex && preserveSizing(element))) {
    for (const name of sizingInputs) manual.add(name);
  }
  if (displayInputs.some(name => manual.has(name)) || hasDisplayConflict(groups)) {
    for (const name of displayInputs) manual.add(name);
  }
  if (manual.has('fxFill') || manual.has('fxFlexFill')) {
    manual.add('fxFill');
    manual.add('fxFlexFill');
  }
  for (const [key, group] of groups) {
    for (const name of manual) delete group[name];
    if (!Object.keys(group).length) groups.delete(key);
  }
}

// CSS order is independent of the order of tokens in class. For intersecting
// aliases, emit one result per disjoint screen using Angular's priority order.
export function resolveGroups(element: Element) {
  const groups = groupDirectives(element.attribs);
  // Remove unsupported inputs and their dependent aliases before expanding
  // overlaps. The converters below this point receive validated literals only.
  preserveDependencies(element, groups);
  if (!groups.size) return;
  const needsLayout = [...groups.values()].some(
    group => group.fxFlexOffset !== undefined || group.fxFlex !== undefined,
  );
  const layouts: ParentLayouts = needsLayout ? parentLayouts(element) : new Map();
  const ranges = Object.values(SCREEN_ALIASES);
  const overlap = ranges.some(aliases => aliases.filter(key => groups.has(key) || layouts.has(key)).length > 1);
  if (!overlap) return { groups, layouts };

  return expandOverlappingAliases(element, groups, layouts);
}

function expandOverlappingAliases(element: Element, groups: DirectiveGroups, layouts: ParentLayouts) {
  const resolved: DirectiveGroups = new Map();
  const expanded: ParentLayouts = new Map();
  const base = groups.get(undefined);
  if (base) resolved.set(undefined, base);
  // Print is independent of the screen ranges being expanded.
  const print = groups.get('print');
  if (print) resolved.set('print', print);
  const baseLayout = layouts.get(undefined);
  if (baseLayout) expanded.set(undefined, baseLayout);
  for (const aliases of Object.values(SCREEN_ALIASES)) {
    const screen = aliases[aliases.length - 1];
    const group: DirectiveGroup = {};
    for (const key of aliases) {
      const layout = layouts.get(key);
      if (layout) expanded.set(screen, { ...expanded.get(screen), ...layout });
      const next = groups.get(key);
      if (!next) continue;
      // fxHide and fxShow set the same Angular visibility input.
      if (next.fxHide !== undefined) delete group.fxShow;
      if (next.fxShow !== undefined) delete group.fxHide;
      Object.assign(group, next);
    }
    if (Object.keys(group).length) resolved.set(screen, group);
  }

  // Expanded directives may have a different suffix from their original.
  for (const [key, group] of groups) {
    if (!key) continue;
    for (const name of FLEX_LAYOUT_ATTRIBUTES) {
      if (group[name] !== undefined) delete element.attribs[flexLayoutAttribute(name, key)];
    }
  }
  return { groups: resolved, layouts: expanded };
}
