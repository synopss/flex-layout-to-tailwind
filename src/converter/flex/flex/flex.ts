import { type Element } from 'domhandler';
import { addClasses } from '../../../util/html';
import { Breakpoint, classesWithBreakpoint, flexLayoutAttribute } from '../../../util/breakpoint';
import { toTailwindValue } from '../../../util/tailwind';

export function convertFxFlexToTailwind(
  element: Element,
  value: string,
  fxGrow: string,
  fxShrink: string,
  breakpoint: Breakpoint | undefined,
): void {
  if (!value && !(fxGrow || fxShrink)) {
    updateElement(element, 'flex-1', breakpoint);
    return;
  }

  if (value === '1 1 0%') {
    updateElement(element, 'flex-1', breakpoint);
    return;
  }

  if (value === '1 1 auto' || (value === 'auto' && !(fxGrow || fxShrink))) {
    updateElement(element, 'flex-auto', breakpoint);
    return;
  }

  if (value === '0 1 auto' || value === 'initial' || value === 'nogrow') {
    updateElement(element, 'flex-initial', breakpoint);
    return;
  }

  if (value === '0 0 auto' || value === 'none') {
    updateElement(element, 'flex-none', breakpoint);
    return;
  }

  if (value === 'grow') {
    updateElement(element, 'basis-full', breakpoint);
    return;
  }

  if (value === 'noshrink') {
    updateElement(element, 'grow shrink-0 basis-auto', breakpoint);
    return;
  }

  const { grow, shrink, basis } = validateFxFlexValue(value, fxGrow, fxShrink);
  updateElement(element, `${grow} ${shrink} ${basis}`, breakpoint);
}

function updateElement(element: Element, classes: string, breakpoint: Breakpoint | undefined): void {
  addClasses(element, classesWithBreakpoint(classes, breakpoint));
  delete element.attribs[flexLayoutAttribute('fxFlex', breakpoint)];
  delete element.attribs[flexLayoutAttribute('fxGrow', breakpoint)];
  delete element.attribs[flexLayoutAttribute('fxShrink', breakpoint)];
}

function validateFxFlexValue(value: string, fxGrow: string, fxShrink: string) {
  value = value?.toLowerCase() ?? '';
  const values = value.split(' ');
  const [grow, shrink, basis] = values;

  if (values.length <= 1) {
    return {
      grow: validateGrowValue(fxGrow),
      shrink: validateShrinkValue(fxShrink),
      basis: validateBasisValue(grow),
    };
  }

  return {
    grow: validateGrowValue(grow),
    shrink: validateShrinkValue(shrink),
    basis: validateBasisValue(basis),
  };
}

function validateGrowValue(value: string): string {
  if (!value) {
    return '';
  }
  const numberValue = Number(value);
  if (numberValue === 1) {
    return 'grow';
  }
  if (numberValue !== 0) {
    return `grow-[${numberValue}]`;
  }
  return `grow-${numberValue}`;
}

function validateShrinkValue(value: string): string {
  if (!value) {
    return '';
  }
  const numberValue = Number(value);
  if (numberValue === 1) {
    return 'shrink';
  }
  if (numberValue !== 0) {
    return `shrink-[${numberValue}]`;
  }
  return `shrink-${numberValue}`;
}

function validateBasisValue(value: string): string {
  if (/\d$/.test(value)) {
    value += '%';
  }
  if (!value) {
    return 'basis-0';
  }
  if (value === 'auto') {
    return 'basis-auto';
  }
  if (value === '100%') {
    return 'basis-full';
  }
  return `basis-${toTailwindValue(value, true)}`;
}
