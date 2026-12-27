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

function flexValues(value: string, group: DirectiveGroup) {
  // A three-part shorthand overrides separate grow and shrink directives.
  const parts = value.split(' ');
  const explicit = parts.length === 3;
  const grow = Number(explicit ? parts[0] : group.fxGrow ?? 1);
  const shrink = Number(explicit ? parts[1] : group.fxShrink ?? 1);
  const basis = parts[2] ?? value;

  switch (basis) {
    case 'none':
      return { grow: 0, shrink: 0, basis: 'auto' };
    case 'initial':
    case 'nogrow':
      return { grow: 0, shrink, basis: 'auto' };
    case 'noshrink':
      return { grow, shrink: 0, basis: 'auto' };
    case 'grow':
      return { grow, shrink, basis: '100%' };
    default:
      return { grow, shrink, basis: /\d$/.test(basis) ? basis + '%' : basis };
  }
}

function resolveSize(value: string, group: DirectiveGroup, layout: ParentLayout): Size {
  const axis = TAILWIND_COLUMN_VALUES.includes(layout.direction ?? '') ? 'h' : 'w';
  const { grow, shrink, basis } = flexValues(value, group);
  const factors = `${factor('grow', grow)} ${factor('shrink', shrink)}`;

  if (basis === 'auto') {
    if (grow === 1 && shrink === 1) return { axis, flex: 'flex-auto' };
    if (grow === 0 && shrink === 1) return { axis, flex: 'flex-initial' };
    if (grow === 0 && shrink === 0) return { axis, flex: 'flex-none' };
    return { axis, flex: `${factors} basis-auto` };
  }

  if (!basis || basis === '0%' || basis === '0px') {
    const shorthand = grow === 1 && shrink === 1 && (basis || (!group.fxGrow && !group.fxShrink));
    return { axis, flex: shorthand ? 'flex-1' : `${factors} basis-0` };
  }

  // Flex-Layout caps percentage items on the main axis. In a wrapping
  // container it also uses that cap as the starting size for line breaking.
  const fixed = !grow && !shrink;
  const percentage = basis.endsWith('%');
  const min = fixed || (!percentage && grow) ? basis : undefined;
  const max = fixed || shrink ? basis : undefined;
  const useFullBasis = basis === '100%' || (percentage && max && !layout.wrap);
  const basisClass = useFullBasis ? 'basis-full' : `basis-[${basis}]`;
  return { axis, flex: `${factors} ${basisClass}`, min, max };
}

function sizeClasses(active: Size, initial?: Size) {
  const classes = [active.flex];

  // Clear constraints from the base layout before setting the new axis.
  if (initial?.min && (!active.min || initial.axis !== active.axis)) classes.push(`min-${initial.axis}-[auto]`);
  if (initial?.max && (!active.max || initial.axis !== active.axis)) classes.push(`max-${initial.axis}-none`);
  if (active.min) classes.push(`min-${active.axis}-[${active.min}]`);
  if (active.max) classes.push(`max-${active.axis}-[${active.max}]`);
  if ((active.min || active.max) && !initial?.min && !initial?.max) classes.push('box-border');
  return classes;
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
  const initial = breakpoint && base.fxFlex !== undefined ? resolveSize(base.fxFlex, base, parent) : undefined;
  const active = resolveSize(value, { ...base, ...group }, { ...parent, ...layouts.get(breakpoint) });
  const classes = sizeClasses(active, initial);

  addClasses(element, classesWithBreakpoint(classes.join(' '), breakpoint));
  for (const name of ['fxFlex', 'fxGrow', 'fxShrink'] as const) {
    delete element.attribs[flexLayoutAttribute(name, breakpoint)];
  }
  // Base modifiers can supply defaults even when only a responsive selector exists.
  delete element.attribs.fxGrow;
  delete element.attribs.fxShrink;
}
