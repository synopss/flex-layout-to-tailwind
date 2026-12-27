import { expectDivClasses } from '../../../util/test-util';

it.each([
  ['fxFlexAlign', 'self-stretch'],
  ['fxFlexAlign=""', 'self-stretch'],
  ['fxFlexAlign="start"', 'self-start'],
  ['fxFlexAlign="center"', 'self-center'],
  ['fxFlexAlign="end"', 'self-end'],
  ['fxFlexAlign="baseline"', 'self-baseline'],
  ['fxFlexAlign="stretch"', 'self-stretch'],
  ['fxFlexAlign="auto"', 'self-auto'],
  ['fxFlexAlign.xs', 'xs:self-stretch'],
])('converts %s to %s', (attributes, classes) => {
  expectDivClasses(attributes, classes);
});
