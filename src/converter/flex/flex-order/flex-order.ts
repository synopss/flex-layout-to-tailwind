import { type Element } from 'domhandler';
import { addClasses } from '../../../util/html';
import { Breakpoint, classWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';

export function convertFxFlexOrderToTailwind(
  element: Element,
  value: string,
  breakpoint: Breakpoint | undefined,
): void {
  addClasses(element, classWithBreakpoint(orderClass(Number(value)), breakpoint));
  delete element.attribs[flexLayoutAttribute('fxFlexOrder', breakpoint)];
}

function orderClass(order: number): string {
  if (order === 0) return 'order-none';
  if (order === 9999) return 'order-last';
  if (order === -9999) return 'order-first';

  const magnitude = Math.abs(order);
  const size = magnitude <= 12 ? magnitude : `[${magnitude}]`;
  return `${order < 0 ? '-' : ''}order-${size}`;
}
