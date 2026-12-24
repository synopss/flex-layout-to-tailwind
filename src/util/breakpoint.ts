import classNames from 'classnames';
import type { FlexLayoutAttribute } from './flex-layout';

export const FLEX_LAYOUT_BREAKPOINTS = [
  'xs',
  'sm',
  'md',
  'lg',
  'xl',
  'lt-sm',
  'lt-md',
  'lt-lg',
  'lt-xl',
  'gt-xs',
  'gt-sm',
  'gt-md',
  'gt-lg',
] as const;

export type Breakpoint = (typeof FLEX_LAYOUT_BREAKPOINTS)[number];

export function classWithBreakpoint(className: string, breakpoint: Breakpoint | undefined): string {
  if (!className) {
    return '';
  }

  return breakpoint ? `${breakpoint}:${className}` : className;
}

export function classesWithBreakpoint(classes: string, breakpoint: Breakpoint | undefined): string {
  return classNames(
    classes.split(' ').map(classeName => {
      return classWithBreakpoint(classeName, breakpoint);
    }),
  );
}

export function flexLayoutAttribute(attribute: FlexLayoutAttribute, breakpoint: Breakpoint | undefined) {
  return breakpoint ? `${attribute}.${breakpoint}` : attribute;
}
