import type { Element } from 'domhandler';
import { addClasses } from '../../../util/html';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';

const mainAxis = new Map([
  ['center', 'justify-center'],
  ['end', 'justify-end'],
  ['flex-end', 'justify-end'],
  ['space-around', 'justify-around'],
  ['space-between', 'justify-between'],
  ['space-evenly', 'justify-evenly'],
]);

const crossAxis = new Map([
  ['start', 'content-start items-start'],
  ['flex-start', 'content-start items-start'],
  ['center', 'content-center items-center'],
  ['end', 'content-end items-end'],
  ['flex-end', 'content-end items-end'],
  ['space-around', 'content-around items-stretch'],
  ['space-between', 'content-between items-stretch'],
  ['baseline', 'content-baseline items-baseline'],
]);

export function convertFxLayoutAlignToTailwind(
  element: Element,
  value: string,
  breakpoint: Breakpoint | undefined,
): void {
  const [main, cross] = value.split(' ');
  const justify = mainAxis.get(main) ?? 'justify-start';
  const align = crossAxis.get(cross) ?? 'content-stretch items-stretch';

  addClasses(element, classesWithBreakpoint(`${justify} ${align}`, breakpoint));
  delete element.attribs[flexLayoutAttribute('fxLayoutAlign', breakpoint)];
}
