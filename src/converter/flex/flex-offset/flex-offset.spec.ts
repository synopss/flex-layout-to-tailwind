import { expectDivClasses } from '../../../util/test-util';
import { transformTemplate } from '../../transform';

describe.each([
  ['default', 'ml'],
  ['flex-row', 'ml'],
  ['flex-col', 'mt'],
])('fxFlexOffset with %s direction', (direction, margin) => {
  it.each([
    ['fxFlexOffset', '0'],
    ['fxFlexOffset=""', '0'],
    ['fxFlexOffset="20"', '[20%]'],
    ['fxFlexOffset="20%"', '[20%]'],
    ['fxFlexOffset="8px"', '2'],
    ['fxFlexOffset="33px"', '[33px]'],
    ['fxFlexOffset="18vh"', '[18vh]'],
    ['fxFlexOffset="15vw"', '[15vw]'],
    ['fxFlexOffset.xs', '0'],
  ])('converts %s on the main axis', (attribute, amount) => {
    const prefix = attribute.endsWith('.xs') ? 'xs:' : '';
    const expected = `${prefix}${margin}-${amount}`;
    if (direction === 'default') {
      expectDivClasses(attribute, expected);
      return;
    }

    const parent = `<div class="flex ${direction}">`;
    const result = transformTemplate(`${parent}<div ${attribute}></div></div>`);
    expect(result).toEqual({ html: `${parent}<div class="${expected}"></div></div>`, warnings: [] });
    expect(transformTemplate(result.html)).toEqual(result);
  });
});
