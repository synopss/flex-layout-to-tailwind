import { expectDivClasses } from '../../../util/test-util';

it.each(['fxLayout', 'fxLayout=""'])('defaults %s to a row', attribute => {
  expectDivClasses(attribute, 'flex flex-row');
});

describe.each([
  ['row', 'flex-row'],
  ['row-reverse', 'flex-row-reverse'],
  ['column', 'flex-col'],
  ['column-reverse', 'flex-col-reverse'],
])('fxLayout direction %s', (direction, expected) => {
  it.each([
    ['', ''],
    [' wrap', ' flex-wrap'],
    [' wrap-reverse', ' flex-wrap-reverse'],
    [' nowrap', ' flex-nowrap'],
  ])('converts the wrap mode "%s" for block and inline flex', (wrap, classes) => {
    expectDivClasses(`fxLayout="${direction}${wrap}"`, `flex ${expected}${classes}`);
    expectDivClasses(`fxLayout="${direction}${wrap} inline"`, `inline-flex ${expected}${classes}`);
  });
});

it('prefixes the default direction at a breakpoint', () => {
  expectDivClasses('fxLayout.xs', 'xs:flex xs:flex-row');
});

it.each(['wrap', 'wrap-reverse'])('resets inherited %s only when the responsive layout omits wrapping', wrap => {
  expectDivClasses(
    `fxLayout="row ${wrap}" fxLayout.xs="row" fxLayout.md="column wrap"`,
    `flex flex-row flex-${wrap} xs:flex xs:flex-row xs:flex-nowrap md:flex md:flex-col md:flex-wrap`,
  );
});
