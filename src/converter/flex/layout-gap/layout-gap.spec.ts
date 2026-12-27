import { expectDivClasses } from '../../../util/test-util';
import { transformTemplate } from '../../transform';

describe('fxLayoutGap directive migration', () => {
  it.each([
    ['fxLayoutGap', ''],
    ['fxLayoutGap=""', ''],
    ['fxLayoutGap="0px"', ' gap-0'],
    ['fxLayoutGap="1px"', ' gap-px'],
    ['fxLayoutGap="20px"', ' gap-5'],
    ['fxLayoutGap="18px"', ' gap-[18px]'],
    ['fxLayoutGap="10vh"', ' gap-[10vh]'],
    ['fxLayoutGap="10vw"', ' gap-[10vw]'],
    ['fxLayoutGap="10%"', ' gap-x-[10%]'],
    ['fxLayoutGap.xs="10px"', ' xs:gap-2.5'],
  ])('converts %s on a row', (attribute, classes) => {
    expectDivClasses(`fxLayout="row" ${attribute}`, 'flex flex-row' + classes);
  });

  it.each([
    'fxLayoutGap="10%"',
    'fxLayoutGap="10px"',
    'fxLayoutGap.xs="10px"',
    'fxLayoutGap="10px" fxLayout.xs="row"',
    'fxLayout.sm="row" fxLayoutGap.xs="10px"',
    'fxLayout="row" fxLayout.xs="{{ direction }}" fxLayoutGap="10px"',
    'fxLayout="row" [fxLayoutGap]="gap"',
  ])('preserves %s when a layout or gap is unknown in any active range', attrs => {
    const html = `<section ${attrs}><div>A</div><div>B</div></section>`;
    const result = transformTemplate(html);
    expect(result.html).toBe(html);
    expect(result.warnings.some(warning => warning.includes('fxLayoutGap'))).toBe(true);
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('allows a gap and layout that only apply together', () => {
    expectDivClasses('fxLayoutGap.xs="8px" fxLayout.xs="row"', 'xs:flex xs:flex-row xs:gap-2');
  });

  it('uses a trailing margin for a percentage gap in a column', () => {
    expectDivClasses(`fxLayout="column" fxLayoutGap="10%"`, 'flex flex-col [&>*:not(:last-child)]:mb-[10%]');
  });

  it.each([
    ['row wrap', 'flex-row flex-wrap', 'mr'],
    ['row-reverse wrap-reverse', 'flex-row-reverse flex-wrap-reverse', 'ml'],
    ['column-reverse', 'flex-col-reverse', 'mt'],
  ])('uses the trailing edge for percentage gaps in %s', (layout, direction, edge) => {
    expectDivClasses(
      `fxLayout="${layout}" fxLayoutGap="10%"`,
      `flex ${direction} [&>*:not(:last-child)]:${edge}-[10%]`,
    );
  });

  it('uses a native column gap for a nonwrapping reverse row', () => {
    expectDivClasses(
      `fxLayout="row-reverse nowrap" fxLayoutGap="10%"`,
      'flex flex-row-reverse flex-nowrap gap-x-[10%]',
    );
  });

  it.each([
    ['20px', '5'],
    ['18px', '[18px]'],
    ['10%', '[10%]'],
    ['10vh', '[10vh]'],
    ['10vw', '[10vw]'],
  ])('targets rendered children for %s grid spacing without changing the host display', (size, amount) => {
    const children = '<ng-container><i>1</i><i>2</i></ng-container><i ngNonBindable>A</i>';
    const result = transformTemplate(`<div fxLayoutGap="${size} grid">${children}</div>`);
    const classes = `-mr-${amount} -mb-${amount} [&>*]:pr-${amount} [&>*]:pb-${amount}`;
    expect(result).toEqual({ html: `<div class="${classes}">${children}</div>`, warnings: [] });
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    [3, 'tw-', 'tw-flex tw-flex-row xs:-tw-mr-5 xs:-tw-mb-5 xs:[&>*]:tw-pr-5 xs:[&>*]:tw-pb-5'],
    [4, 'tw', 'tw:flex tw:flex-row tw:xs:-mr-5 tw:xs:-mb-5 tw:xs:[&>*]:pr-5 tw:xs:[&>*]:pb-5'],
  ] as const)('prefixes grid spacing on Tailwind %i', (major, prefix, classes) => {
    const input = '<div fxLayout="row" fxLayoutGap.xs="20px grid"><i ngNonBindable></i></div>';
    const result = transformTemplate(input, { major, prefix });
    expect(result).toEqual({ html: `<div class="${classes}"><i ngNonBindable></i></div>`, warnings: [] });
    expect(transformTemplate(result.html, { major, prefix })).toEqual(result);
  });
});

describe('fixed gaps in wrapping layouts', () => {
  it.each([
    ['row wrap', 'flex-row flex-wrap', 'mr'],
    ['row-reverse wrap', 'flex-row-reverse flex-wrap', 'ml'],
    ['column wrap-reverse', 'flex-col flex-wrap-reverse', 'mb'],
    ['column-reverse wrap', 'flex-col-reverse flex-wrap', 'mt'],
  ])('preserves the trailing margin for %s', (layout, direction, edge) => {
    const result = transformTemplate(`<div fxLayout="${layout}" fxLayoutGap="10px"><i>A</i><i>B</i></div>`);
    expect(result).toEqual({
      html: `<div class="flex ${direction} [&>*:not(:last-child)]:${edge}-2.5"><i>A</i><i>B</i></div>`,
      warnings: [],
    });
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    [
      'fxLayout="row wrap" fxLayout.xs="row"',
      'flex-row flex-wrap [&>*:not(:last-child)]:mr-2 xs:flex xs:flex-row xs:flex-nowrap xs:[&>*:not(:last-child)]:mr-0 xs:gap-2',
    ],
    [
      'fxLayout.xs="column wrap" fxLayout="row"',
      'flex-row gap-2 xs:flex xs:flex-col xs:flex-wrap xs:gap-0 xs:[&>*:not(:last-child)]:mb-2',
    ],
  ])('clears stale spacing across %s', (attrs, classes) => {
    const result = transformTemplate(`<div ${attrs} fxLayoutGap="8px"><i>A</i><i>B</i></div>`);
    expect(result).toEqual({ html: `<div class="flex ${classes}"><i>A</i><i>B</i></div>`, warnings: [] });
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    'fxHide.xs',
    'fxFlexOrder="1"',
    'class="hidden"',
    `class="{{ visible ? '' : 'hidden' }}"`,
    `[className]="inline ? 'hidden' : ''"`,
    'bind-className="classes"',
    'class.hidden="{{true}}"',
    'class="[display:none]"',
    'class="xs:[order:-2]"',
    'class="&#104;idden"',
    'style="display/**/:none"',
    'style="display&#58;none"',
    'style="/* fallback */ order:-2"',
    '[attr.class]="classes"',
    `[attr.style]="'display:none'"`,
    'data-bind-attr.class="classes"',
  ])('keeps wrapped gaps with %s for review', attr => {
    const html =
      '<div style="width:320px" fxLayout="row wrap" fxLayoutGap="8px">' +
      `<i style="width:156px">A</i><i style="width:156px">B</i><i ${attr}>C</i></div>`;
    const result = transformTemplate(html);
    expect(result.html).toBe(html);
    expect(result.warnings).toContain('Manual migration required for fxLayoutGap');
    expect(transformTemplate(result.html)).toEqual(result);
  });
});
