import { expectValidChildConversion, expectValidConversion } from '../../../util/test-util';
import { transformTemplate } from '../../transform';

describe('fxLayoutGap directive migration', () => {
  it('should convert fxLayoutGap with no value', () => {
    expectValidConversion(`<div fxLayoutGap></div>`, 'flex');
  });

  it('should convert fxLayoutGap with empty value', () => {
    expectValidConversion(`<div fxLayoutGap=""></div>`, 'flex');
  });

  it('should convert fxLayoutGap="0"', () => {
    expectValidConversion(`<div fxLayoutGap="0px"></div>`, 'flex gap-0');
  });

  it('should convert fxLayoutGap="1px"', () => {
    expectValidConversion(`<div fxLayoutGap="1px"></div>`, 'flex gap-px');
  });

  it('should convert fxLayoutGap with valid tailwind px value', () => {
    expectValidConversion(`<div fxLayoutGap="20px"></div>`, 'flex gap-5');
  });

  it('should convert fxLayoutGap with non-valid tailwind px value', () => {
    expectValidConversion(`<div fxLayoutGap="18px"></div>`, 'flex gap-[18px]');
  });

  it('should convert fxLayoutGap with vh value', () => {
    expectValidConversion(`<div fxLayoutGap="10vh"></div>`, 'flex gap-[10vh]');
  });

  it('should convert fxLayoutGap with vw value', () => {
    expectValidConversion(`<div fxLayoutGap="10vw"></div>`, 'flex gap-[10vw]');
  });

  it('should convert fxLayoutGap with % value', () => {
    expectValidConversion(`<div fxLayoutGap="10%"></div>`, 'flex gap-x-[10%]');
  });

  it('should convert fxLayoutGap with % value with fxLayout="column"', () => {
    expectValidConversion(
      `<div fxLayout="column" fxLayoutGap="10%"></div>`,
      'flex flex-col [&>*:not(:last-child)]:mb-[10%]',
    );
  });

  it.each([
    ['row wrap', 'flex-row flex-wrap', 'mr'],
    ['row-reverse wrap-reverse', 'flex-row-reverse flex-wrap-reverse', 'ml'],
    ['column-reverse', 'flex-col-reverse', 'mt'],
  ])('uses the trailing edge for percentage gaps in %s', (layout, direction, edge) => {
    expectValidConversion(
      `<div fxLayout="${layout}" fxLayoutGap="10%"></div>`,
      `flex ${direction} [&>*:not(:last-child)]:${edge}-[10%]`,
    );
  });

  it('uses a native column gap for a nonwrapping reverse row', () => {
    expectValidConversion(
      `<div fxLayout="row-reverse nowrap" fxLayoutGap="10%"></div>`,
      'flex flex-row-reverse flex-nowrap gap-x-[10%]',
    );
  });

  it('should convert fxLayoutGap with grid and valid tailwind px value"', () => {
    expectValidConversion(`<div fxLayoutGap="20px grid"><div>child</div></div>`, 'flex -mr-5 -mb-5');
    expectValidChildConversion(`<div fxLayoutGap="20px grid"><div>child</div></div>`, 'pr-5 pb-5');
  });

  it('should convert fxLayoutGap with grid and non-valid tailwind px value"', () => {
    expectValidConversion(`<div fxLayoutGap="18px grid"><div>child</div></div>`, 'flex -mr-[18px] -mb-[18px]');
    expectValidChildConversion(`<div fxLayoutGap="18px grid"><div>child</div></div>`, 'pr-[18px] pb-[18px]');
  });

  it('should convert fxLayoutGap with grid and % value"', () => {
    expectValidConversion(`<div fxLayoutGap="10% grid"><div>child</div></div>`, 'flex -mr-[10%] -mb-[10%]');
    expectValidChildConversion(`<div fxLayoutGap="10% grid"><div>child</div></div>`, 'pr-[10%] pb-[10%]');
  });

  it('should convert fxLayoutGap with grid and vh value"', () => {
    expectValidConversion(`<div fxLayoutGap="10vh grid"><div>child</div></div>`, 'flex -mr-[10vh] -mb-[10vh]');
    expectValidChildConversion(`<div fxLayoutGap="10vh grid"><div>child</div></div>`, 'pr-[10vh] pb-[10vh]');
  });

  it('should convert fxLayoutGap with grid and vw value"', () => {
    expectValidConversion(`<div fxLayoutGap="10vw grid"><div>child</div></div>`, 'flex -mr-[10vw] -mb-[10vw]');
    expectValidChildConversion(`<div fxLayoutGap="10vw grid"><div>child</div></div>`, 'pr-[10vw] pb-[10vw]');
  });

  it('should convert fxLayoutGap with breakpoint', () => {
    expectValidConversion(`<div fxLayoutGap.xs></div>`, 'xs:flex');
  });

  it('should convert fxLayoutGap with grid and breakpoint"', () => {
    expectValidConversion(`<div fxLayoutGap.xs="20px grid"><div>child</div></div>`, 'xs:flex xs:-mr-5 xs:-mb-5');
    expectValidChildConversion(`<div fxLayoutGap.xs="20px grid"><div>child</div></div>`, 'xs:pr-5 xs:pb-5');
  });
});

describe('percentage gaps with responsive children', () => {
  it.each(['fxLayout="row" fxLayoutGap="10%"', 'fxLayoutGap="10%" fxLayout="row"'])(
    'spaces visible flex items in %s without reserving space for the hidden last item',
    attrs => {
      const input = `<section ${attrs}><i fxFlex="100">a</i><i fxFlex="100">b</i><i fxHide.xs>c</i></section>`;
      const result = transformTemplate(input);
      const item = 'grow shrink basis-full max-w-[100%] box-border';
      expect(result).toEqual({
        html:
          `<section class="flex flex-row gap-x-[10%]"><i class="${item}">a</i><i class="${item}">b</i>` +
          '<i class="xs:hidden">c</i></section>',
        warnings: [],
      });
      expect(transformTemplate(result.html)).toEqual(result);
    },
  );

  it.each([
    '<i hidden></i>',
    '<i [hidden]="flag"></i>',
    '<i style="display:none"></i>',
    '<i style="order:2"></i>',
    '<i class="sm:hidden"></i>',
    '<ng-container><i class="hidden"></i></ng-container>',
  ])('uses native spacing with %s', child => {
    const result = transformTemplate(`<div fxLayout="row" fxLayoutGap="10%"><i></i>${child}</div>`);
    expect(result).toEqual({ html: `<div class="flex flex-row gap-x-[10%]"><i></i>${child}</div>`, warnings: [] });
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    [
      'fxLayout="row" fxLayoutGap.xs="10%"',
      'flex flex-row xs:flex xs:gap-x-[10%]',
      'fxFlexOrder="2" fxFlexOffset="8px"',
      'order-2 ml-2',
    ],
    [
      'fxLayout="column" fxLayout.xs="row" fxLayoutGap="10%"',
      'flex flex-col [&>*:not(:last-child)]:mb-[10%] xs:flex xs:flex-row xs:[&>*:not(:last-child)]:mb-0 xs:gap-x-[10%]',
      'fxHide.xs',
      'xs:hidden',
    ],
    [
      'fxLayout="row" fxLayout.xs="row wrap" fxLayoutGap="10%"',
      'flex flex-row gap-x-[10%] xs:flex xs:flex-row xs:flex-wrap xs:gap-x-0 xs:[&>*:not(:last-child)]:mr-[10%]',
      'fxFlexOrder.gt-xs="2"',
      'gt-xs:order-2',
    ],
    [
      'fxLayout="row wrap" fxLayoutGap="10%" fxLayout.xs="row"',
      'flex flex-row flex-wrap [&>*:not(:last-child)]:mr-[10%] xs:flex xs:flex-row xs:flex-nowrap xs:[&>*:not(:last-child)]:mr-0 xs:gap-x-[10%]',
      'fxFlexOrder.xs="1"',
      'xs:order-1',
    ],
    [
      'fxLayout="row" fxLayout.xs="row-reverse" fxLayoutGap="10%"',
      'flex flex-row gap-x-[10%] xs:flex xs:flex-row-reverse',
      'fxFlexOffset.sm="8px"',
      'sm:ml-2',
    ],
  ])('resolves %s against only the active child modifiers', (attrs, classes, child, childClasses) => {
    const result = transformTemplate(`<div ${attrs}><i ${child}></i><i></i></div>`);
    expect(result).toEqual({
      html: `<div class="${classes}"><i class="${childClasses}"></i><i></i></div>`,
      warnings: [],
    });
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    '[fxLayout]="direction" fxLayoutGap="10%"',
    'fxLayout="row" fxLayout.lt-md="column" fxLayoutGap="10%"',
    'fxLayout="row" fxLayout.xs="row wrap" fxLayoutGap="10%"',
    'fxLayout="row" fxLayout.lt-md="row-reverse" fxLayoutGap="10%"',
    'fxLayout="column-reverse" fxLayout.xs="column" fxLayoutGap="10%"',
  ])('keeps conflicting child margins for manual review with %s', attrs => {
    const input = `<section ${attrs}><i fxFlexOffset.xs="8px"></i><i fxHide.xs></i></section>`;
    const result = transformTemplate(input);
    expect(result.html).toBe(input);
    expect(result.warnings).toContain('Manual migration required for fxLayoutGap');
  });
});

it.each([
  [3, 'tw-', 'class="tw-hidden"'],
  [3, 'tw-', 'class="tw-order-2"'],
  [3, 'tw-', '[class.tw-hidden]="hide"'],
  [4, 'tw', '[class.tw:hidden]="hide"'],
] as const)('preserves column gaps with prefixed child styles under Tailwind %i', (major, prefix, attributes) => {
  const html = `<div fxLayout="column" fxLayoutGap="10%"><i></i><i ${attributes}></i></div>`;
  const result = transformTemplate(html, { major, prefix });
  expect(result.html).toBe(html);
  expect(result.warnings).toHaveLength(2);
});
