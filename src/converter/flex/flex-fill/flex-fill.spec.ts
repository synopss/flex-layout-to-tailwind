import { expectDivClasses } from '../../../util/test-util';

it.each([
  ['fxFlexFill', 'h-full w-full min-h-full min-w-full'],
  ['fxFill=""', 'h-full w-full min-h-full min-w-full'],
])('converts %s to %s', (attributes, classes) => {
  expectDivClasses(attributes, classes);
});
