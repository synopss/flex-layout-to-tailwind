import { type Element } from 'domhandler';
import { addClasses } from '../../../util/html';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';

const directions = new Map([
  ['row', 'flex-row'],
  ['column', 'flex-col'],
  ['row-reverse', 'flex-row-reverse'],
  ['column-reverse', 'flex-col-reverse'],
]);

export function parseLayout(value: string) {
  const [direction, second, third] = value.toLowerCase().split(' ');
  const wrap = second === 'inline' ? third : second;

  return {
    direction: directions.get(direction) ?? 'flex-row',
    wrap: ['wrap', 'wrap-reverse', 'nowrap'].includes(wrap) ? `flex-${wrap}` : '',
    flex: second === 'inline' || third ? 'inline-flex' : 'flex',
  };
}

export function convertFxLayoutToTailwind(
  element: Element,
  value: string,
  breakpoint: Breakpoint | undefined,
  base?: string,
): void {
  const { direction, wrap } = parseLayout(value);
  // An active fxLayout replaces the entire flex-flow, including an omitted wrap mode.
  const inherited = breakpoint && base && parseLayout(base).wrap;
  const reset = inherited && inherited !== 'flex-nowrap' ? 'flex-nowrap' : '';
  addClasses(element, classesWithBreakpoint(`${direction} ${wrap || reset}`, breakpoint));
  delete element.attribs[flexLayoutAttribute('fxLayout', breakpoint)];
}
