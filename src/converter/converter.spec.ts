import { transformTemplate } from './transform';

describe('responsive directives', () => {
  it('finds a responsive-only element and leaves bindings and unsupported variants alone', () => {
    const input =
      '<main><div fxLayout.lt-md="column" [fxLayout]="mode" fxLayout.custom="row"></div>' +
      '<span [fxFlex]="size" fxFill.md fxLayout.xs.extra="row"></span></main>';
    const result = transformTemplate(input);
    expect(result.html).toBe(input.replace('fxLayout.lt-md="column"', 'class="lt-md:flex lt-md:flex-col"'));
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    'fxLayout="row" fxLayout.xs="column" fxLayout.gt-sm="row wrap"',
    'fxLayout.gt-sm="row wrap" fxLayout.xs="column" fxLayout="row"',
  ])('converts %s completely in one pass', attrs => {
    const result = transformTemplate(`<div class="card" ${attrs}></div>`);
    expect(result.html).toBe(
      '<div class="card flex flex-row xs:flex xs:flex-col gt-sm:flex gt-sm:flex-row gt-sm:flex-wrap"></div>',
    );
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('uses the matching layout for percentage gaps, falling back to the base layout', () => {
    const { html } = transformTemplate(
      '<div fxLayoutGap.sm="5%" fxLayoutGap.xs="8%" fxLayout="column" fxLayout.xs="row" fxLayoutGap="10%"></div>',
    );
    expect(html).toBe(
      '<div class="flex flex-col space-y-[10%] xs:flex xs:flex-row xs:space-x-[8%] sm:flex sm:space-y-[5%]"></div>',
    );
  });

  it('pairs flex modifiers by breakpoint and removes only converted visibility attributes', () => {
    const { html } = transformTemplate(
      '<div fxFlex.md="50" fxGrow.md="2" fxFlex="100" fxGrow="1" fxHide="condition" fxHide.sm fxShow.lg="false"></div>',
    );
    expect(html).toBe(
      '<div class="grow basis-full sm:hidden md:grow-[2] md:basis-1/2 lg:hidden" fxHide="condition"></div>',
    );
  });
});
