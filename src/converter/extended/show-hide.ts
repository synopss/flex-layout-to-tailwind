import { type Element } from 'domhandler';
import { addClasses } from '../../util/html';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute } from '../../util/breakpoint';

export function convertFxHideToTailwind(element: Element, value: string, breakpoint: Breakpoint | undefined): void {
  if (value === 'true' || value === '') {
    addClasses(element, classesWithBreakpoint('hidden', breakpoint));
    delete element.attribs[flexLayoutAttribute('fxHide', breakpoint)];
  } else if (value === 'false') {
    addClasses(element, classesWithBreakpoint('block', breakpoint));
    delete element.attribs[flexLayoutAttribute('fxHide', breakpoint)];
  }
}

export function convertFxShowToTailwind(element: Element, value: string, breakpoint: Breakpoint | undefined): void {
  if (value === 'true' || value === '') {
    addClasses(element, classesWithBreakpoint('block', breakpoint));
    delete element.attribs[flexLayoutAttribute('fxShow', breakpoint)];
  } else if (value === 'false') {
    addClasses(element, classesWithBreakpoint('hidden', breakpoint));
    delete element.attribs[flexLayoutAttribute('fxShow', breakpoint)];
  }
}
