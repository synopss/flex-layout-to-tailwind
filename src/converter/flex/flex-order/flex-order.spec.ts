import { expectDivClasses } from '../../../util/test-util';

it.each([
  ['fxFlexOrder', 'order-none'],
  ['fxFlexOrder=""', 'order-none'],
  ['fxFlexOrder="0"', 'order-none'],
  ['fxFlexOrder="12"', 'order-12'],
  ['fxFlexOrder="13"', 'order-[13]'],
  ['fxFlexOrder="-12"', '-order-12'],
  ['fxFlexOrder="-13"', '-order-[13]'],
  ['fxFlexOrder="9999"', 'order-last'],
  ['fxFlexOrder="-9999"', 'order-first'],
  ['fxFlexOrder.xs', 'xs:order-none'],
])('converts %s to %s', (attributes, classes) => {
  expectDivClasses(attributes, classes);
});
