import { type Element } from 'domhandler';
import { addClasses } from '../../../util/html';
import { Breakpoint, classWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';

export function convertFxFlexAlignToTailwind(
  element: Element,
  value: string,
  breakpoint: Breakpoint | undefined,
): void {
  addClasses(element, classWithBreakpoint(`self-${value || 'stretch'}`, breakpoint));
  delete element.attribs[flexLayoutAttribute('fxFlexAlign', breakpoint)];
}
