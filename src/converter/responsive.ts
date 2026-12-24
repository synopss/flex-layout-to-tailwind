import type { Element } from 'domhandler';
import { Breakpoint, FLEX_LAYOUT_BREAKPOINTS, SCREEN_ALIASES, flexLayoutAttribute } from '../util/breakpoint';
import { DirectiveGroup, DirectiveGroups, FLEX_LAYOUT_ATTRIBUTES, groupDirectives } from '../util/flex-layout';
import { parentClasses } from '../util/html';
import { TAILWIND_LAYOUT_VALUES } from '../util/tailwind';
import { isLiteral } from './literals';

function parentDirections(element: Element) {
  const directions = new Map<Breakpoint | undefined, string>();
  for (const token of parentClasses(element)) {
    const [prefix, value] = token.split(':');
    if (!value && TAILWIND_LAYOUT_VALUES.includes(prefix)) directions.set(undefined, prefix);
    if (TAILWIND_LAYOUT_VALUES.includes(value)) {
      const breakpoint = FLEX_LAYOUT_BREAKPOINTS.find(name => name === prefix);
      if (breakpoint) directions.set(breakpoint, value);
    }
  }
  return directions;
}

// CSS order is independent of the order of tokens in class. For intersecting
// aliases, emit one result per disjoint screen using Angular's priority order.
export function resolveGroups(element: Element) {
  const groups = groupDirectives(element.attribs);
  if (!groups.size) return;
  const hasOffset = [...groups.values()].some(group => group.fxFlexOffset !== undefined);
  const directions = hasOffset ? parentDirections(element) : new Map<Breakpoint | undefined, string>();
  const ranges = Object.values(SCREEN_ALIASES);
  const overlap = ranges.some(aliases => aliases.filter(key => groups.has(key) || directions.has(key)).length > 1);
  if (!overlap) return { groups, directions };

  // A partial expansion would leave overlapping source directives and new
  // utilities on the same element. Let the transformer report those attributes.
  for (const group of groups.values()) {
    if ((group.fxGrow !== undefined || group.fxShrink !== undefined) && group.fxFlex === undefined) return;
    for (const name of FLEX_LAYOUT_ATTRIBUTES) {
      const value = group[name];
      if (value !== undefined && !isLiteral(name, value)) return;
    }
  }

  const resolved: DirectiveGroups = new Map();
  const axes = new Map<Breakpoint | undefined, string>();
  const base = groups.get(undefined);
  if (base) resolved.set(undefined, base);
  const baseDirection = directions.get(undefined);
  if (baseDirection) axes.set(undefined, baseDirection);
  for (const aliases of ranges) {
    const screen = aliases[aliases.length - 1];
    const group: DirectiveGroup = {};
    for (const key of aliases) {
      const direction = directions.get(key);
      if (direction) axes.set(screen, direction);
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
  return { groups: resolved, directions: axes };
}
