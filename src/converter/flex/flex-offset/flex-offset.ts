import type { Element } from 'domhandler';
import type { ParentLayouts } from '../../responsive';
import { addClasses } from '../../../util/html';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';
import { TAILWIND_COLUMN_VALUES, toTailwindValue } from '../../../util/tailwind';

function margin(direction?: string) {
  return direction && TAILWIND_COLUMN_VALUES.includes(direction) ? 'mt' : 'ml';
}

export function convertFxFlexOffsetToTailwind(
  element: Element,
  breakpoint: Breakpoint | undefined,
  layouts: ParentLayouts,
  offset?: string,
  base?: string,
): void {
  const baseDirection = layouts.get(undefined)?.direction;
  const initial = margin(baseDirection);
  const active = margin(layouts.get(breakpoint)?.direction ?? baseDirection);
  const changedAxis = base !== undefined && initial !== active;
  if (offset === undefined && !changedAxis) return;

  // Flex-Layout interprets a unitless offset as a percentage.
  const value = offset ?? base ?? '';
  const length = /\d$/.test(value) ? value + '%' : value;
  const size = length ? toTailwindValue(length) : '0';
  const reset = changedAxis ? initial + '-0' : '';
  addClasses(element, classesWithBreakpoint(`${reset} ${active}-${size}`, breakpoint));
  delete element.attribs[flexLayoutAttribute('fxFlexOffset', breakpoint)];
}
