import { type Element } from 'domhandler';
import { addClasses, parentClasses } from '../../../util/html';
import { Breakpoint, classWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';
import { TAILWIND_COLUMN_VALUES, toTailwindValue } from '../../../util/tailwind';

export function convertFxFlexOffsetToTailwind(
  element: Element,
  value: string,
  breakpoint: Breakpoint | undefined,
): void {
  const classValue = validateFxFlexOffsetValue(value);
  const marginPrefix = validateParent(element);

  addClasses(element, classWithBreakpoint(`${marginPrefix}-${classValue}`, breakpoint));
  delete element.attribs[flexLayoutAttribute('fxFlexOffset', breakpoint)];
}

function validateFxFlexOffsetValue(value: string): string {
  value = value?.toLowerCase() ?? '';
  if (!value) {
    return '0';
  }
  if (/\d$/.test(value)) {
    value += '%';
  }
  return toTailwindValue(value);
}

function validateParent(element: Element): string {
  const parent = parentClasses(element);
  if (parent.some(x => TAILWIND_COLUMN_VALUES.includes(x))) {
    return 'mt';
  }
  return 'ml';
}
