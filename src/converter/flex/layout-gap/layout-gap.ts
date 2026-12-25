import { type Element, isTag } from 'domhandler';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute, SCREEN_ALIASES } from '../../../util/breakpoint';
import { angularInput, type DirectiveGroup, groupDirectives } from '../../../util/flex-layout';
import { addClasses } from '../../../util/html';
import { toTailwindValue } from '../../../util/tailwind';
import { isLiteral } from '../../literals';
import { parseLayout } from '../layout/layout';
import { conflictsWithGap, hasChildSpacingConflict, hasSpacingConflict } from './spacing-conflicts';

const trailingMargin: Record<string, string> = {
  'flex-row': 'mr',
  'flex-row-reverse': 'ml',
  'flex-col': 'mb',
  'flex-col-reverse': 'mt',
};

// Flex-Layout sorts visible children before adding margins. Native column-gap
// follows visual order, but last-child cannot, and a reverse offset can occupy
// the same margin as the gap even if we switch to native spacing.
export function needsManualGap(element: Element): boolean {
  const names = Object.entries(element.attribs).map(([name, value]) => angularInput(name, value));
  const inputs = names.filter(name => /^(?:\[|bind-)?fxLayoutGap(?:\.|\]|$)/.test(name));
  if (!inputs.length) return false;
  const groups = groupDirectives(element.attribs);
  const gaps = [...groups.values()].flatMap(group => group.fxLayoutGap ?? []);
  if (gaps.length !== inputs.length || gaps.some(value => !isLiteral('fxLayoutGap', value))) return true;

  // Switching modes must also clear child padding and negative margins.
  const grids = gaps.filter(value => value.endsWith(' grid'));
  if (grids.length) {
    return (
      grids.length !== gaps.length ||
      hasSpacingConflict(element, 'margin') ||
      hasChildSpacingConflict(element, 'padding')
    );
  }

  if (names.some(name => /^(?:\[|bind-)fxLayout(?:\.|\]|$)/.test(name))) return true;

  const nativeGapConflict = hasSpacingConflict(element, 'gap');
  let native = false;
  const manual = Object.values(SCREEN_ALIASES).some(aliases => {
    const active: DirectiveGroup = { ...groups.get(undefined) };
    for (const alias of aliases) Object.assign(active, groups.get(alias));
    if (active.fxLayoutGap === undefined) return false;

    // A gap alone does not establish a flex container, even on a block host.
    if (active.fxLayout === undefined) {
      if (active.fxLayoutAlign === undefined || !isLiteral('fxLayoutAlign', active.fxLayoutAlign)) return true;
    } else if (!isLiteral('fxLayout', active.fxLayout)) return true;

    const margins = !spacing(active.fxLayoutGap, active.fxLayout).startsWith('gap');
    if (!margins) {
      native = true;
      if (nativeGapConflict) return true;
    }
    const reverse = /-reverse/i.test(active.fxLayout ?? '');
    if (!margins && !reverse) return false;
    return element.children.some(child => isTag(child) && conflictsWithGap(element, child, aliases, margins, reverse));
  });
  return manual || hasChildSpacingConflict(element, 'margin', native);
}

function spacing(value: string, layout = '') {
  // A native gap inserts extra space between wrapped lines. Preserve each
  // trailing margin, including the one on the last item of a non-final line.
  const { direction, wrap } = parseLayout(layout);
  if (!wrap || wrap === 'flex-nowrap') {
    if (!value.endsWith('%')) return 'gap';
    if (direction.startsWith('flex-row')) return 'gap-x';
  }
  return `[&>*:not(:last-child)]:${trailingMargin[direction]}`;
}

function resetSpacing(initial: string | undefined, active: string) {
  if (!initial || initial === active) return '';
  // The gap shorthand already replaces column-gap. In the other direction
  // clear just row-gap so shorthand ordering cannot override the new value.
  if (initial === 'gap-x' && active === 'gap') return '';
  if (initial === 'gap' && active === 'gap-x') return 'gap-y-0';
  return initial + '-0';
}

export function convertFxLayoutGapToTailwind(
  element: Element,
  group: DirectiveGroup,
  base: DirectiveGroup,
  breakpoint?: Breakpoint,
): void {
  if (group.fxLayoutGap !== undefined) delete element.attribs[flexLayoutAttribute('fxLayoutGap', breakpoint)];
  const value = group.fxLayoutGap ?? base.fxLayoutGap;
  if (!value) return;
  const [size, grid] = value.split(' ');
  const amount = toTailwindValue(size);
  const classes = (tokens: string) => classesWithBreakpoint(tokens, breakpoint);
  if (grid) {
    if (group.fxLayoutGap === undefined) return;
    // Target rendered children even when ng-container disappears or
    // ngNonBindable prevents us from editing the child's attributes.
    addClasses(element, classes(`-mr-${amount} -mb-${amount} [&>*]:pr-${amount} [&>*]:pb-${amount}`));
    return;
  }

  // Percentage margins use the container's width even in a column. A CSS
  // gap would resolve against height instead. Clear the old edge on a direction change.
  const active = spacing(size, group.fxLayout ?? base.fxLayout);
  const initial = base.fxLayoutGap && spacing(base.fxLayoutGap, base.fxLayout);
  if (group.fxLayoutGap === undefined && active === initial) return;

  const reset = resetSpacing(initial, active);
  addClasses(element, classes(`${reset} ${active}-${amount}`));
}
