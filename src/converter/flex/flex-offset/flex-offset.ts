import type { Element } from 'domhandler';
import { addClasses } from '../../../util/html';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';
import { TAILWIND_COLUMN_VALUES, toTailwindValue } from '../../../util/tailwind';

function margin(direction?: string) {
  return direction && TAILWIND_COLUMN_VALUES.includes(direction) ? 'mt' : 'ml';
}

export function convertFxFlexOffsetToTailwind(
  element: Element,
  breakpoint: Breakpoint | undefined,
  directions: Map<Breakpoint | undefined, string>,
  offset?: string,
  base?: string,
): void {
  const initial = margin(directions.get(undefined));
  const active = margin(directions.get(breakpoint) ?? directions.get(undefined));
  if (offset === undefined && (base === undefined || active === initial)) return;
  const value = offset ?? base ?? '';
  const size = value ? toTailwindValue(/\d$/.test(value) ? value + '%' : value) : '0';
  const reset = base !== undefined && initial !== active ? initial + '-0' : '';
  addClasses(element, classesWithBreakpoint(`${reset} ${active}-${size}`, breakpoint));
  delete element.attribs[flexLayoutAttribute('fxFlexOffset', breakpoint)];
}
