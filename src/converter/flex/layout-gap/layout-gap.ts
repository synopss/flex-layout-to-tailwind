import { type Element, isTag } from 'domhandler';
import { addClasses } from '../../../util/html';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';
import { TAILWIND_COLUMN_VALUES, toTailwindValue } from '../../../util/tailwind';
import { validateFxLayoutValue } from '../layout/layout';
import type { DirectiveGroup } from '../../../util/flex-layout';

function spacing(value: string, layout = '') {
  if (!value.endsWith('%')) return 'gap';
  const { direction } = validateFxLayoutValue(layout);
  return TAILWIND_COLUMN_VALUES.includes(direction) ? 'space-y' : 'space-x';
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
    addClasses(element, classes(`-mr-${amount} -mb-${amount}`));
    for (const node of element.children) {
      if (isTag(node)) addClasses(node, classes(`pr-${amount} pb-${amount}`));
    }
  } else {
    // Percentage margins use the container's width even in a column. A CSS
    // gap would resolve against height instead. Clear any inherited old axis.
    const active = spacing(size, group.fxLayout ?? base.fxLayout);
    const initial = base.fxLayoutGap && spacing(base.fxLayoutGap, base.fxLayout);
    const reset = initial && initial !== active ? initial + '-0' : '';
    if (group.fxLayoutGap === undefined && !reset) return;
    addClasses(element, classes(`${reset} ${active}-${amount}`));
  }
}
