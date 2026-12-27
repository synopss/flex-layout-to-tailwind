import { transformTemplate } from './transform';

describe('partially supported responsive directives', () => {
  it.each([
    ['[fxLayout]="mode"', 'fxLayout.xs="column"'],
    ['fxLayout="row"', 'bind-fxLayout.md="mode"'],
    ['fxLayout="{{direction}}"', 'fxLayoutAlign.xs="center"'],
    ['fxLayout="row"', '[fxLayoutAlign]="alignment"'],
    ['fxLayout="row"', 'fxLayout.custom="column"'],
    ['fxLayoutAlign="unsupported"', 'fxLayoutAlign.xs="end"'],
    ['fxHide="custom"', 'fxShow.xs'],
    ['[gdColumns]="tracks"', 'gdColumns.xs="1fr"'],
    ['gdRows="1fr"', 'gdRows.xs="var(--rows)"'],
    ['gdColumns="1fr"', '[gdGap.xs]="gap"'],
    ['gdRows="var(--rows)"', 'fxHide.xs'],
    ['data-bind-fxFlexOrder="order"', 'fxFlexOrder.lt-lg="2"'],
    ['fxFlexAlign="center"', 'fxFlexAlign.xs="{{align}}"'],
    ['fxFlexOffset="12px"', '[fxFlexOffset.sm]="amount"'],
    ['fxFlex="50"', 'fxFlex.custom="100"'],
  ])('keeps %s together with %s in either order', (a, b) => {
    for (const attrs of [`${a} ${b}`, `${b} ${a}`]) {
      const html = `<div ${attrs}></div>`;
      const result = transformTemplate(html);
      expect(result.html).toBe(html);
      expect(result.warnings).toHaveLength(2);
      expect(transformTemplate(result.html)).toEqual(result);
    }
  });

  it('still converts an independent input on the same element', () => {
    const result = transformTemplate('<i [fxFlexOrder]="order" fxFlexOrder.md="2" fxFlexAlign="end"></i>');
    expect(result.html).toBe('<i [fxFlexOrder]="order" fxFlexOrder.md="2" class="self-end"></i>');
    expect(transformTemplate(result.html)).toEqual(result);
  });
});
