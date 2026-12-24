import { transformTemplate } from './transform';

describe('dependent directive inputs', () => {
  it.each([
    'style="flex:none" [fxFlex]="compact ? 100 : 50"',
    'style="flex:none" fxFlex="50" [fxGrow]="0"',
    'style="min-width:0" fxFlex="100px" [fxGrow]="grow"',
    'fxFlex="50" [fxGrow]="getGrow()" [fxShrink]="shrink"',
    '[fxGrow]="grow" fxFlex.xs="50" [style.flex-grow]="amount"',
    'gdColumns="1fr" gdInline="prefix{{value}}"',
    'gdColumns="1fr" [gdInline]="inline" style="display:block"',
    'fxFlex="50" [fxShrink]="state" DATA-[class]="other"',
    'fxFlex="50" data-bind-fxGrow="grow" [fxShrink]="shrink" [class]="classes"',
    'fxFlex="50" fxGrow="{{grow + scale}}"',
    'gdRows="1fr" DATA-[gdInline]="inline" [class]="classes"',
    'fxFlex.gt-xs="50" bind-fxShrink="getShrink()" fxFlex.md="100"',
    'fxFlex="100px" fxFlex.xs="{{ size }}" fxGrow="1"',
    'fxFlex="50" fxGrow="2" [fxFlex.md]="size"',
    'gdColumns="1fr 1fr" [gdInline]="isInline()"',
    'bind-gdInline="inline" gdGap="var(--spacing)" gdRows.xs="auto"',
    'gdInline gdColumns.gt-xs="1fr" gdRows.md="auto" fxHide fxShow.xs',
  ])('keeps the input owner for %s while converting unrelated attributes', attrs => {
    const input = `<div ${attrs} fxFlexOrder="2"></div>`;
    const result = transformTemplate(input);
    expect(result.html).toBe(`<div ${attrs} class="order-2"></div>`);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('ignores plain HTML data attributes', () => {
    expect(transformTemplate('<div data-fxGrow="2" fxFlex></div>')).toEqual({
      html: '<div data-fxGrow="2" class="flex-1"></div>',
      warnings: [],
    });
  });

  it('uses and removes static base modifiers with a responsive-only selector', () => {
    const result = transformTemplate('<div fxGrow="2" fxFlex.xs="50" fxShrink="1"></div>');
    expect(result).toEqual({
      html: '<div class="xs:grow-[2] xs:shrink xs:basis-full xs:max-w-[50%] xs:box-border"></div>',
      warnings: [],
    });
    expect(transformTemplate(result.html)).toEqual(result);
  });
});

describe('parent-dependent flex sizing', () => {
  it.each(['fxLayout="row" fxLayout.xs="column-reverse"', 'fxLayout.xs="column-reverse" fxLayout="row"'])(
    'moves inherited bounds to the active axis for %s',
    attrs => {
      const result = transformTemplate(`<div ${attrs}><b fxFlex="100px"></b></div>`);
      expect(result.html).toContain('xs:min-w-[auto] xs:max-w-none xs:min-h-[100px] xs:max-h-[100px]');
      expect(transformTemplate(result.html)).toEqual(result);
    },
  );

  it('uses the percentage basis for wrapped lines and resets stale constraints', () => {
    const result = transformTemplate(
      '<div fxLayout="row wrap" fxLayout.xs="row"><i fxFlex="33.3" fxFlex.md="auto"></i></div>',
    );
    expect(result.html).toContain('basis-[33.3%] max-w-[33.3%]');
    expect(result.html).toContain('xs:basis-full xs:max-w-[33.3%]');
    expect(result.html).toContain('md:flex-auto md:max-w-none');
    expect(transformTemplate(result.html)).toEqual(result);
  });
});

describe('layouts requiring runtime information', () => {
  it.each([
    '<section fxLayout="row wrap" fxLayoutGap="10%"><i fxFlex="100"></i><i fxHide.xs></i></section>',
    '<div fxLayout="column" fxLayoutGap.xs="10%"><i fxFlexOrder="2">A</i><i fxFlexOrder="1">B</i></div>',
    '<div fxLayoutGap="10%" fxLayout.sm="row-reverse"><i fxFlexOffset="8px">A</i><i>B</i></div>',
    '<div fxLayout="column-reverse" fxLayoutGap="5%"><i [fxFlexOffset]="offset"></i></div>',
    '<div fxLayout="column" fxLayoutGap="10%"><i></i><i hidden></i></div>',
    '<div fxLayout="column" fxLayoutGap="10%"><i></i><i [hidden]="true"></i></div>',
    '<div fxLayout="column" fxLayoutGap="10%"><i></i><i style="display:none"></i></div>',
    '<div fxLayout="column" fxLayoutGap="10%"><i style="order:2"></i><i style="order:1"></i></div>',
    '<div fxLayout="column" fxLayoutGap="10%"><ng-container><i fxHide></i></ng-container></div>',
    '<div fxLayoutGap="10%" gdInline gdColumns="1fr"></div>',
    '<div fxLayout="row" fxLayoutGap="10%" fxLayoutGap.xs="8px grid"><i></i><i></i></div>',
    '<span fxShow fxHide.xs data-[style.display]="mode">hi</span>',
    '<span fxShow fxHide.xs style="display:inline-block!important">hi</span>',
    '<span fxHide fxShow.xs [style.display]="display">hi</span>',
    '<span class="inline-block md:flex" fxHide>hi</span>',
    '<span fxShow.xs fxHide fxLayout="row inline">hi</span>',
    '<span fxLayoutGap="8px">hi</span>',
  ])('keeps %s intact and still converts siblings', html => {
    const result = transformTemplate(html + '<p fxHide></p>');
    expect(result.html).toBe(html + '<p class="hidden"></p>');
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(transformTemplate(result.html)).toEqual(result);
  });
});
