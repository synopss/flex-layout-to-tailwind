import { type Element, isTag } from 'domhandler';
import { addClasses } from '../../../util/html';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';
import { isArbitraryValue, TAILWIND_COLUMN_VALUES, TAILWIND_ROW_VALUES, toTailwindValue } from '../../../util/tailwind';
import { validateFxLayoutValue } from '../layout/layout';

export function convertFxLayoutGapToTailwind(
  element: Element,
  fxLayout: string,
  value: string,
  breakpoint: Breakpoint | undefined,
): void {
  const { direction, flex } = validateFxLayoutValue(fxLayout);
  const { gap, child } = validateFxLayoutGapValue(value, direction);

  addClasses(element, classesWithBreakpoint(`${flex} ${gap}`, breakpoint));
  delete element.attribs[flexLayoutAttribute('fxLayoutGap', breakpoint)];
  if (child) {
    for (const node of element.children) {
      if (isTag(node)) addClasses(node, classesWithBreakpoint(child, breakpoint));
    }
  }
}

function validateFxLayoutGapValue(value: string, direction: string) {
  value = value?.toLowerCase() ?? '';
  const [gap, grid] = value.split(' ');

  return validateGap(gap, direction, grid);
}

function validateGap(value: string, direction: string, grid: string) {
  const tailwindValue = toTailwindValue(value);

  const isPercent = value.endsWith('%');
  let gap: string;

  if (grid) {
    gap = `-mr-${tailwindValue} -mb-${tailwindValue}`;
  } else if (isPercent) {
    gap = validatePercentGap(tailwindValue, direction);
  } else if (isArbitraryValue(value) || value === '0') {
    gap = `gap-${tailwindValue}`;
  } else {
    gap = '';
  }

  return {
    gap,
    child: grid ? `pr-${tailwindValue} pb-${tailwindValue}` : '',
  };
}

function validatePercentGap(value: string, direction: string): string {
  let axis: string;
  if (TAILWIND_COLUMN_VALUES.includes(direction)) {
    axis = 'y';
  } else if (TAILWIND_ROW_VALUES.includes(direction)) {
    axis = 'x';
  } else {
    return '';
  }
  return `space-${axis}-${value}`;
}
