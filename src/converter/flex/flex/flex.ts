import type { Element } from 'domhandler';
import { addClasses } from '../../../util/html';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';
import type { DirectiveGroup } from '../../../util/flex-layout';
import { TAILWIND_COLUMN_VALUES } from '../../../util/tailwind';
import type { ParentLayout, ParentLayouts } from '../../responsive';

type Size = { flex: string; axis: 'w' | 'h'; min?: string; max?: string };

function factor(name: 'grow' | 'shrink', value: number) {
  if (value === 1) return name;
  return value === 0 ? `${name}-0` : `${name}-[${value}]`;
}

function size(value: string, group: DirectiveGroup, layout: ParentLayout): Size {
  const axis = TAILWIND_COLUMN_VALUES.includes(layout.direction ?? '') ? 'h' : 'w';
  const parts = value.split(' ');
  let grow = Number(parts.length === 3 ? parts[0] : group.fxGrow ?? 1);
  let shrink = Number(parts.length === 3 ? parts[1] : group.fxShrink ?? 1);
  let basis = parts[2] ?? value;
  if (basis === 'initial' || basis === 'nogrow' || basis === 'none') grow = 0;
  if (basis === 'noshrink' || basis === 'none') shrink = 0;
  if (['initial', 'nogrow', 'noshrink', 'none'].includes(basis)) basis = 'auto';
  const factors = `${factor('grow', grow)} ${factor('shrink', shrink)}`;
  if (basis === 'auto') {
    if (grow === 1 && shrink === 1) return { axis, flex: 'flex-auto' };
    if (grow === 0 && shrink === 1) return { axis, flex: 'flex-initial' };
    if (grow === 0 && shrink === 0) return { axis, flex: 'flex-none' };
    return { axis, flex: `${factors} basis-auto` };
  }

  if (basis === 'grow') basis = '100%';
  if (/\d$/.test(basis)) basis += '%';
  if (!basis || basis === '0%' || basis === '0px') {
    const shorthand = grow === 1 && shrink === 1 && (basis || (!group.fxGrow && !group.fxShrink));
    return { axis, flex: shorthand ? 'flex-1' : `${factors} basis-0` };
  }

  // Flex-Layout caps percentage items on the main axis. In a wrapping
  // container it also uses that cap as the starting size for line breaking.
  const fixed = !grow && !shrink;
  const percent = basis.endsWith('%');
  const min = fixed || (!percent && grow) ? basis : undefined;
  const max = fixed || shrink ? basis : undefined;
  const full = basis === '100%' || (percent && max && !layout.wrap);
  return { axis, flex: `${factors} basis-${full ? 'full' : `[${basis}]`}`, min, max };
}

export function convertFxFlexToTailwind(
  element: Element,
  group: DirectiveGroup,
  base: DirectiveGroup,
  breakpoint: Breakpoint | undefined,
  layouts: ParentLayouts,
): void {
  const value = group.fxFlex ?? base.fxFlex;
  if (value === undefined || (group.fxFlex === undefined && !layouts.has(breakpoint))) return;
  const parent = layouts.get(undefined) ?? {};
  const initial = breakpoint && base.fxFlex !== undefined ? size(base.fxFlex, base, parent) : undefined;
  const active = size(value, { ...base, ...group }, { ...parent, ...layouts.get(breakpoint) });
  const classes = [active.flex];
  if (initial?.min && (!active.min || initial.axis !== active.axis)) classes.push(`min-${initial.axis}-[auto]`);
  if (initial?.max && (!active.max || initial.axis !== active.axis)) classes.push(`max-${initial.axis}-none`);
  if (active.min) classes.push(`min-${active.axis}-[${active.min}]`);
  if (active.max) classes.push(`max-${active.axis}-[${active.max}]`);
  if ((active.min || active.max) && !initial?.min && !initial?.max) classes.push('box-border');
  addClasses(element, classesWithBreakpoint(classes.join(' '), breakpoint));
  for (const name of ['fxFlex', 'fxGrow', 'fxShrink'] as const) {
    delete element.attribs[flexLayoutAttribute(name, breakpoint)];
  }
  // Base modifiers can supply defaults even when only a responsive selector exists.
  delete element.attribs.fxGrow;
  delete element.attribs.fxShrink;
}
