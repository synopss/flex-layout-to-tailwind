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

// Angular Flex-Layout media priorities, lowest first. The exact screen wins.
export const SCREEN_ALIASES = {
  xs: ['lt-xl', 'lt-lg', 'lt-md', 'lt-sm', 'xs'],
  sm: ['gt-xs', 'lt-xl', 'lt-lg', 'lt-md', 'sm'],
  md: ['gt-xs', 'gt-sm', 'lt-xl', 'lt-lg', 'md'],
  lg: ['gt-xs', 'gt-sm', 'gt-md', 'lt-xl', 'lg'],
  xl: ['gt-xs', 'gt-sm', 'gt-md', 'gt-lg', 'xl'],
} as const satisfies Record<string, readonly Breakpoint[]>;
