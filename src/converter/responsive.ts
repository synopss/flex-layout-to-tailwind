import type { Element } from 'domhandler';
import { Breakpoint, FLEX_LAYOUT_BREAKPOINTS, SCREEN_ALIASES, flexLayoutAttribute } from '../util/breakpoint';
import {
  angularInput,
  DirectiveGroup,
  DirectiveGroups,
  FLEX_LAYOUT_ATTRIBUTES,
  groupDirectives,
} from '../util/flex-layout';
import { parentClasses } from '../util/html';
import { TAILWIND_LAYOUT_VALUES } from '../util/tailwind';
import { preserveSizing } from './bindings';
import { isLiteral } from './literals';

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

// fxGrow and fxShrink are inputs of fxFlex, and gdInline needs a grid directive.
// Keep their selectors in the source before expanding or deleting any aliases.
function preserveDependencies(element: Element, groups: DirectiveGroups) {
  const names = Object.entries(element.attribs).map(([name, value]) => angularInput(name, value));
  const inlineGrid = names.some(name => /^(?:\[|bind-)?gdInline(?:\.|\]|$)/.test(name));
  const sizing = ['fxFlex', 'fxGrow', 'fxShrink'] as const;
  const manualFlex =
    names.some(name => /^(?:\[|bind-)(?:fxFlex|fxGrow|fxShrink)(?:\.|\]|$)/.test(name)) ||
    (names.some(name => /^(?:fxFlex|fxGrow|fxShrink)(?:\.|$)/.test(name)) && preserveSizing(element)) ||
    [...groups.values()].some(group => sizing.some(name => group[name] !== undefined && !isLiteral(name, group[name])));
  for (const [key, group] of groups) {
    if (manualFlex) for (const name of sizing) delete group[name];
    if (inlineGrid) {
      delete group.gdColumns;
      delete group.gdRows;
      delete group.gdGap;
      delete group.fxHide;
      delete group.fxShow;
    }
    if (!Object.keys(group).length) groups.delete(key);
  }
}

// CSS order is independent of the order of tokens in class. For intersecting
// aliases, emit one result per disjoint screen using Angular's priority order.
export function resolveGroups(element: Element) {
  const groups = groupDirectives(element.attribs);
  preserveDependencies(element, groups);
  if (!groups.size) return;
  const needsLayout = [...groups.values()].some(
    group => group.fxFlexOffset !== undefined || group.fxFlex !== undefined,
  );
  const layouts: ParentLayouts = needsLayout ? parentLayouts(element) : new Map();
  const ranges = Object.values(SCREEN_ALIASES);
  const overlap = ranges.some(aliases => aliases.filter(key => groups.has(key) || layouts.has(key)).length > 1);
  if (!overlap) return { groups, layouts };

  // A partial expansion would leave overlapping source directives and new
  // utilities on the same element. Let the transformer report those attributes.
  for (const group of groups.values()) {
    for (const name of FLEX_LAYOUT_ATTRIBUTES) {
      const value = group[name];
      if (value !== undefined && !isLiteral(name, value)) return;
    }
  }

  const resolved: DirectiveGroups = new Map();
  const expanded: ParentLayouts = new Map();
  const base = groups.get(undefined);
  if (base) resolved.set(undefined, base);
  const baseLayout = layouts.get(undefined);
  if (baseLayout) expanded.set(undefined, baseLayout);
  for (const aliases of ranges) {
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
