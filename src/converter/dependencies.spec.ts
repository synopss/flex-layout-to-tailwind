import { transformTemplate } from './transform';

describe('dependent directive inputs', () => {
  it.each([
    'style="flex:none" fxFlex="50"',
    'fxFlex="50" style="color: red; flex: none"',
    'fxFlex.xs="50" [style.maxWidth.px]="cap" fxFlex="100"',
    'fxGrow="2" fxFlex="100px" [style.flex-grow]="amount"',
    'fxFlex="50" [class.max-w-full]="wide"',
    'fxFlex="50" [class.min-block-0]="compact"',
    'data-bind-class.basis-full="wide" fxFlex="50" [fxShrink]="shrink"',
    'style="flex:none" [fxFlex]="compact ? 100 : 50"',
    'style="flex:none" fxFlex="50" [fxGrow]="0"',
    'style="min-width:0" fxFlex="100px" [fxGrow]="grow"',
    'fxFlex="50" [fxGrow]="getGrow()" [fxShrink]="shrink"',
    '[fxGrow]="grow" fxFlex.xs="50" [style.flex-grow]="amount"',
    'gdColumns="1fr" gdInline="prefix{{value}}"',
    'gdColumns="1fr" [gdInline]="inline" style="display:block"',
    `fxFlex="50" [fxShrink]="state" DATA-[class]="'card'"`,
    `fxFlex="50" data-bind-fxGrow="grow" [fxShrink]="shrink" [class]="'card'"`,
    'fxFlex="50" fxGrow="{{grow + scale}}"',
    `gdRows="1fr" DATA-[gdInline]="inline" [class]="'card'"`,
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

  it.each([
    `[attr.class]="wide ? 'max-w-full' : ''"`,
    `[class]="wide ? 'max-w-full' : ''"`,
    `[ngClass]="{'max-w-full': wide}"`,
    `[ngClass.xs]="'max-w-full'"`,
    'data-bind-ngClass.gt-sm="classes"',
    '[ngStyle.md]="styles"',
    `class="card {{ wide ? 'max-w-full' : '' }}"`,
    'class="{{ classes }}"',
    '[className]="classes"',
    'data-bind-class="classes"',
    'style="/* fallback */ flex:none"',
    'class="grow&#45;0"',
    'class="flex&#x2d;none"',
    'style="flex&#58;none"',
    'style="color:red; flex-basis /* override */ : 50px"',
    'style="box-sizing:content-box;padding:20px"',
    'style="max-inline-size:80%"',
    'style="min-block-size:20px"',
    '[style.minInlineSize.px]="size"',
    '[style.max-block-size]="size"',
    '[style.boxSizing]="model"',
    '[style.box-sizing]="model"',
  ])('protects static and bound sizing from %s', conflict => {
    for (const sizing of ['fxFlex="50"', 'fxFlex="50" [fxGrow]="grow"']) {
      for (const attrs of [`${conflict} ${sizing}`, `${sizing} ${conflict}`]) {
        const html = `<i ${attrs}></i>`;
        const result = transformTemplate(html);
        expect(result.html).toBe(html);
        expect(result.warnings).toContain('Manual migration required for fxFlex');
        expect(transformTemplate(result.html)).toEqual(result);
      }
    }
  });

  it('still converts sizing beside a specific unrelated class and commented-out styles', () => {
    const result = transformTemplate('<i [class.active]="active" style="/* flex:none */color:red" fxFlex="50"></i>');
    expect(result.html).toContain('max-w-[50%]');
    expect(result.warnings).toEqual([]);
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    'fxFlex="50" fxFlex.xs="40" fxShrink.xs="0"',
    'fxGrow.xs="2" fxFlex.xs="40" fxFlex="50"',
    'fxFlex.xs="40" [fxShrink.xs]="0" fxFlex="50"',
    'fxShrink.xs="0" [fxFlex.xs]="compact ? 40 : 80" fxFlex="50"',
    'fxFlex.gt-xs="40" fxGrow.gt-xs="2" fxFlex.md="50"',
    'fxFlex="50" fxGrow.custom="2"',
  ])('keeps unsupported responsive factors and their owners together for %s', attributes => {
    for (const direction of ['row wrap', 'column']) {
      const input = `<section fxLayout="${direction}"><i ${attributes}></i></section>`;
      const result = transformTemplate(input);
      expect(result.html).toContain(`<i ${attributes}></i>`);
      expect(result.warnings).toContainEqual(expect.stringMatching(/fx(?:Grow|Shrink)\./));
      expect(transformTemplate(result.html)).toEqual(result);
    }
  });

  it.each([
    [undefined, 'max-w-full'],
    [undefined, 'hover:max-inline-full'],
    [undefined, 'min-inline-0'],
    [{ major: 4, prefix: 'tw' }, 'tw:md:min-block-8!'],
    [{ major: 4, prefix: 'tw' }, 'tw:max-block-full'],
    [undefined, 'basis-full'],
    [undefined, 'md:flex-1'],
    [undefined, 'grow-0'],
    [undefined, '[max-width:100%]'],
    [undefined, '[max-inline-size:100%]'],
    [undefined, '[div:hover_&]:[max-width:100%]'],
    [{ major: 3, prefix: 'tw-' }, '[min-block-size:5px]'],
    [{ major: 4, prefix: 'tw' }, 'tw:md:[max-block-size:20px]'],
    [undefined, '[box-sizing:content-box]'],
    [{ major: 3, prefix: 'tw-' }, 'tw-max-w-full'],
    [{ major: 3, prefix: 'tw-' }, '[flex:none]'],
    [{ major: 3, prefix: 'tw-' }, 'xs:!tw-shrink-0'],
    [{ major: 4, prefix: 'tw' }, 'tw:max-w-full'],
    [{ major: 4, prefix: 'tw' }, 'tw:xs:grow-0!'],
  ] as const)('checks existing sizing utilities with prefix %j and class %s', (prefix, token) => {
    for (const family of ['fxFlex="1 0 50%"', '[fxFlex]="compact ? 100 : 50" [fxShrink]="shrink"']) {
      const classes = `class="card ${token}"`;
      for (const attrs of [`${family} ${classes}`, `${classes} ${family}`]) {
        const input = `<div ${attrs}></div>`;
        const result = transformTemplate(input, prefix);
        expect(result.html).toBe(input);
        expect(result.warnings).toContainEqual(expect.stringContaining('fxFlex'));
        expect(transformTemplate(result.html, prefix)).toEqual(result);
      }
    }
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
