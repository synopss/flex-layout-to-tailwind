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
      '<div class="flex flex-col [&>*:not(:last-child)]:mb-[10%] xs:flex xs:flex-row ' +
        'xs:[&>*:not(:last-child)]:mb-0 xs:gap-x-[8%] sm:[&>*:not(:last-child)]:mb-[5%]"></div>',
    );
  });

  it('keeps unsupported responsive factors and removes only converted visibility attributes', () => {
    const { html } = transformTemplate(
      '<div fxFlex.md="50" fxGrow.md="2" fxFlex="100" fxGrow="1" fxHide="condition" fxHide.sm fxShow.lg="false"></div>',
    );
    expect(html).toBe(
      '<div fxFlex.md="50" fxGrow.md="2" fxFlex="100" fxGrow="1" fxHide="condition" class="sm:hidden lg:hidden"></div>',
    );
  });
});

describe('responsive layout interactions', () => {
  it.each([
    ['fxHide fxLayout.xs="column"', 'hidden xs:hidden xs:flex-col'],
    ['fxLayout="column" fxHide fxShow.xs', 'hidden flex-col xs:flex'],
    ['fxHide fxHide.sm="false" gdColumns="1fr"', 'hidden grid-cols-[1fr] sm:grid'],
    [
      'fxLayout="row" fxLayoutGap="10%" fxLayout.xs="column"',
      'flex flex-row gap-x-[10%] xs:flex xs:flex-col xs:gap-x-0 xs:[&>*:not(:last-child)]:mb-[10%]',
    ],
    ['fxLayout="row" fxLayoutGap="10%" fxLayoutGap.xs="8px"', 'flex flex-row gap-x-[10%] xs:gap-2'],
    ['fxLayout="row" fxLayoutGap="8px" fxLayoutGap.xs="10%"', 'flex flex-row gap-2 xs:gap-y-0 xs:gap-x-[10%]'],
  ])('emits compatible classes for %s', (attributes, classes) => {
    const result = transformTemplate(`<section ${attributes}></section>`);
    expect(result).toEqual({ html: `<section class="${classes}"></section>`, warnings: [] });
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    'fxLayout="row" fxLayout.gt-xs="column" fxLayout.md="row"',
    'fxLayout.md="row" fxLayout.gt-xs="column" fxLayout="row"',
  ])('resolves aliases without relying on CSS rule order for %s', attributes => {
    const result = transformTemplate(`<div class="card" ${attributes}></div>`);
    expect(result.html).toBe(
      '<div class="card flex flex-row sm:flex sm:flex-col md:flex md:flex-row lg:flex lg:flex-col xl:flex xl:flex-col"></div>',
    );
    expect(result.warnings).toEqual([]);
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('resolves the most specific active visibility input and carries through the base layout', () => {
    const result = transformTemplate('<div fxLayout="row" fxHide.gt-xs fxShow.lt-lg fxHide.sm></div>');
    expect(result.html).toBe('<div class="flex flex-row xs:flex sm:hidden md:flex lg:hidden xl:hidden"></div>');
  });

  it('leaves ambiguous aliases in the template for manual migration', () => {
    const input = '<div fxLayout.gt-xs="column" fxLayout.md="{{ direction }}"></div>';
    const result = transformTemplate(input);
    expect(result.html).toBe(input);
    expect(result.warnings).toHaveLength(2);
  });

  it('keeps the child layout independent of its parent while moving inherited offsets to the active axis', () => {
    const result = transformTemplate(
      '<div fxLayout="column" fxLayout.xs="row"><i fxLayoutAlign="center" fxLayout="row" fxFlexOffset="8px"></i></div>',
    );
    expect(result.html).toBe(
      '<div class="flex flex-col xs:flex xs:flex-row"><i class="flex justify-center content-stretch items-stretch flex-row mt-2 xs:mt-0 xs:ml-2"></i></div>',
    );
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('resolves an offset against the parent direction across overlapping ranges', () => {
    const result = transformTemplate(
      '<div fxLayout="row" fxLayout.gt-xs="column"><span fxFlexOffset.lt-lg="8px"></span></div>',
    );
    expect(result.html).toContain('<span class="xs:ml-2 sm:mt-2 md:mt-2">');
    expect(transformTemplate(result.html)).toEqual(result);
  });
});
