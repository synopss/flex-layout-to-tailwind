import { type Element } from 'domhandler';
import { addClasses } from '../../../util/html';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';

export const LAYOUT_VALUES = ['row', 'column', 'row-reverse', 'column-reverse'];
export const INLINE = 'inline';

export function convertFxLayoutToTailwind(
  element: Element,
  value: string,
  breakpoint: Breakpoint | undefined,
  base?: string,
): void {
  const { direction, wrap } = validateFxLayoutValue(value);
  // An active fxLayout replaces the entire flex-flow, including an omitted wrap mode.
  const inherited = breakpoint && base && validateFxLayoutValue(base).wrap;
  const reset = inherited && inherited !== 'flex-nowrap' ? 'flex-nowrap' : '';
  addClasses(element, classesWithBreakpoint(`${direction} ${wrap || reset}`, breakpoint));
  delete element.attribs[flexLayoutAttribute('fxLayout', breakpoint)];
}

export function validateFxLayoutValue(value: string) {
  value = value?.toLowerCase() ?? '';
  let [direction, wrap, inline] = value.split(' ');

  if (!LAYOUT_VALUES.some(x => x === direction)) {
    direction = LAYOUT_VALUES[0];
  }

  if (wrap === INLINE) {
    wrap = inline !== INLINE ? inline : '';
    inline = INLINE;
  }

  return {
    direction: validateDirection(direction),
    wrap: validateWrap(wrap),
    flex: validateFlex(!!inline),
  };
}

function validateDirection(value: string): string {
  switch (value) {
    case 'row':
      value = 'flex-row';
      break;
    case 'column':
      value = 'flex-col';
      break;
    case 'row-reverse':
      value = 'flex-row-reverse';
      break;
    case 'column-reverse':
      value = 'flex-col-reverse';
      break;
    default:
      value = '';
      break;
  }
  return value;
}

function validateWrap(value: string): string {
  switch (value) {
    case 'wrap':
      value = 'flex-wrap';
      break;
    case 'wrap-reverse':
      value = 'flex-wrap-reverse';
      break;
    case 'nowrap':
      value = 'flex-nowrap';
      break;
    default:
      value = '';
      break;
  }
  return value;
}

function validateFlex(value: boolean): string {
  return value ? 'inline-flex' : 'flex';
}
