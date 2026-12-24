import { type Element } from 'domhandler';
import { addClasses } from '../../../util/html';
import { Breakpoint, classWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';

const FLEX_ALIGN_VALUES = ['auto', 'start', 'end', 'center', 'stretch', 'baseline'];

export function convertFxFlexAlignToTailwind(
  element: Element,
  value: string,
  breakpoint: Breakpoint | undefined,
): void {
  const classValue = validateFxFlexAlignValue(value);

  addClasses(element, classWithBreakpoint(classValue, breakpoint));
  delete element.attribs[flexLayoutAttribute('fxFlexAlign', breakpoint)];
}

function validateFxFlexAlignValue(value: string): string {
  if (FLEX_ALIGN_VALUES.includes(value)) {
    return `self-${value}`;
  }

  return 'self-stretch';
}
