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
  const initial = margin(layouts.get(undefined)?.direction);
  const active = margin(layouts.get(breakpoint)?.direction ?? layouts.get(undefined)?.direction);
  if (offset === undefined && (base === undefined || active === initial)) return;
  const value = offset ?? base ?? '';
  const size = value ? toTailwindValue(/\d$/.test(value) ? value + '%' : value) : '0';
  const reset = base !== undefined && initial !== active ? initial + '-0' : '';
  addClasses(element, classesWithBreakpoint(`${reset} ${active}-${size}`, breakpoint));
  delete element.attribs[flexLayoutAttribute('fxFlexOffset', breakpoint)];
}
