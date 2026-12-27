import { transformTemplate } from '../../transform';

describe('inline styles competing with gap utilities', () => {
  it.each([
    ['fxLayoutGap="8px" fxLayout="row wrap"', '<i>A</i><i fxHide.print>B</i>'],
    ['fxLayoutGap="8px" fxLayout="row wrap"', '<i style="margin-right:0">A</i>'],
    ['fxLayoutGap="8px" fxLayout="row wrap"', '<i style="/* fallback */ margin-right:40px">A</i>'],
    ['fxLayoutGap="8px" fxLayout="row wrap"', '<i style="margin-right/**/:40px">A</i>'],
    ['fxLayoutGap="8px" fxLayout="row wrap"', '<i style="margin&#45;right:40px">A</i>'],
    ['fxLayout="column" fxLayoutGap.xs="10%"', '<i [style.marginBottom.px]="size">A</i>'],
    ['fxLayout="row" fxLayoutGap="8px"', '<ng-container><i style="margin:0">A</i></ng-container>'],
    ['fxLayout="row" fxLayoutGap="8px" style="color:red; column-gap:4px"', '<i>A</i>'],
    ['fxLayout="row" fxLayoutGap="8px" style="/* fallback */ gap:40px"', '<i>A</i>'],
    ['fxLayout="row" fxLayoutGap="8px" style="column-gap/**/:40px"', '<i>A</i>'],
    ['fxLayout="row" fxLayoutGap="8px" style="gap&#58;40px"', '<i>A</i>'],
    ['[style.rowGap.px]="size" fxLayoutGap="8px" fxLayout="column"', '<i>A</i>'],
    ['fxLayoutGap="8px grid" style="margin:0"', '<i>A</i>'],
    ['bind-style.margin-bottom="size" fxLayoutGap="8px grid"', '<i>A</i>'],
    ['fxLayoutGap="8px grid"', '<i ngNonBindable style="padding:0">A</i>'],
    ['fxLayoutGap="8px grid"', '<i ngNonBindable style="/* fallback */ padding-right:40px">A</i>'],
    ['fxLayoutGap="8px grid"', '<i style="padding-right/**/:40px">A</i>'],
    ['fxLayoutGap="8px grid"', '<i style="padding-right&#58;40px">A</i>'],
    [
      'fxLayoutGap="8px grid"',
      '<ng-container><ng-container><i style="padding-right:0">A</i></ng-container></ng-container>',
    ],
    ['fxLayoutGap.xs="8px grid"', '<ng-container><i data-[style.paddingRight.px]="size">A</i></ng-container>'],
    ['fxLayoutGap="8px grid"', '<ng-container><i [ngStyle]="styles">A</i></ng-container>'],
  ])('preserves %s with %s for manual review', (attrs, child) => {
    const html = `<section ${attrs}>${child}<b>B</b></section>`;
    const result = transformTemplate(html);
    expect(result.html).toBe(html);
    expect(result.warnings).toContainEqual(expect.stringContaining('fxLayoutGap'));
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('ignores unrelated declarations and spacing below rendered children', () => {
    const children = '<ng-container><i [style.width.px]="width"><span style="padding:0">A</span></i></ng-container>';
    const result = transformTemplate(`<section style="color:red" fxLayoutGap="8px grid">${children}</section>`);
    expect(result.html).toContain('class="-mr-2 -mb-2 [&>*]:pr-2 [&>*]:pb-2"');
    expect(result.html).toContain(children);
    expect(result.warnings).toEqual([]);
    expect(transformTemplate(result.html)).toEqual(result);
  });
});

describe('spacing utilities masked by Angular inline styles', () => {
  it.each([
    [undefined, 'class="mr-8"'],
    [undefined, `[ngClass.xs]="'mr-8'"`],
    [undefined, 'data-bind-ngStyle.lt-md="styles"'],
    [undefined, 'class="xs:-mx-4"'],
    [undefined, 'class="-mbs-4"'],
    [{ major: 4, prefix: 'tw' }, 'class="tw:xs:mbe-2!"'],
    [undefined, 'class="[margin-inline-end:32px]"'],
    [undefined, 'class="m&#45;4"'],
    [undefined, 'class="card {{ classes }}"'],
    [undefined, '[class.mr-8]="wide"'],
    [undefined, 'class.mr-8="{{wide}}"'],
    [undefined, '[ngClass]="classes"'],
    [{ major: 3, prefix: 'tw-' }, 'class="xs:-tw-mr-8"'],
    [{ major: 3, prefix: 'tw-' }, 'ngNonBindable class="tw-mr-8"'],
    [{ major: 4, prefix: 'tw' }, 'class="tw:md:me-4!"'],
  ] as const)('keeps margins for prefix %j and %s', (prefix, attribute) => {
    for (const attrs of ['fxLayoutGap="8px" fxLayout="row"', 'fxLayout="row" fxLayoutGap.xs="8px"']) {
      const html = `<section ${attrs}><ng-container><i ${attribute}>A</i></ng-container><b>B</b></section>`;
      const result = transformTemplate(html, prefix);
      expect(result.html).toBe(html);
      expect(result.warnings).toContainEqual(expect.stringContaining('fxLayoutGap'));
      expect(transformTemplate(result.html, prefix)).toEqual(result);
    }
  });

  it.each([
    ['class="ml-8"', ''],
    ['[class.mt-4]="active"', ''],
    ['', 'class="pl-8"'],
    ['', 'class="pbs-8"'],
    ['', '[class.pbe-2]="active"'],
    ['', 'class="xs:[padding-top:4px]"'],
    ['', 'data-bind-class.px-2="wide"'],
  ])('keeps grid spacing with %s on the host and %s on a child', (host, child) => {
    const html = `<div ${host} fxLayoutGap="8px grid"><i ${child}></i><i></i></div>`;
    const result = transformTemplate(html);
    expect(result.html).toBe(html);
    expect(result.warnings).toContain('Manual migration required for fxLayoutGap');
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each(['class="px-8"', '[class.active]="wide"', `[ngClass]="'highlight'"`, `[class]="'px-8'"`])(
    'allows independent child utilities in %s',
    attribute => {
      const result = transformTemplate(`<div fxLayout="row" fxLayoutGap="8px"><i ${attribute}></i><i></i></div>`);
      expect(result.html).toContain('gap-2');
      expect(result.warnings).toEqual([]);
    },
  );
});

describe('existing native gap utilities', () => {
  it.each([
    [undefined, 'class="gap-8"'],
    [undefined, 'class="gap-2"'],
    [undefined, 'class="sm:!gap-x-4"'],
    [undefined, 'class="gap-y-[10px]"'],
    [undefined, 'class="[gap:32px]"'],
    [undefined, 'class="gap&#45;8"'],
    [undefined, `class="card {{ wide ? 'gap-8' : '' }}"`],
    [undefined, '[class.gap-2]="false"'],
    [undefined, 'class.gap-2="{{none}}"'],
    [undefined, 'data-bind-class.gap-2="false"'],
    [undefined, '[class]="classes"'],
    [undefined, '[ngClass]="classes"'],
    [{ major: 3, prefix: 'tw-' }, 'class="xs:!tw-gap-8"'],
    [{ major: 3, prefix: 'tw-' }, 'class="md:[column-gap:4px]"'],
    [{ major: 3, prefix: 'tw-' }, '[class.tw-gap-2]="false"'],
    [{ major: 4, prefix: 'tw' }, 'class="tw:sm:gap-4!"'],
    [{ major: 4, prefix: 'tw' }, 'class="tw:[gap:4px]"'],
    [{ major: 4, prefix: 'tw' }, '[class.tw:gap-2]="false"'],
  ] as const)('preserves conflicts with prefix %j and %s', (prefix, attribute) => {
    const layout = 'fxLayout="row" fxLayoutGap="8px"';
    for (const attrs of [`${attribute} ${layout}`, `${layout} ${attribute}`]) {
      const html = `<div ${attrs}><i>A</i><i>B</i></div>`;
      const result = transformTemplate(html, prefix);
      expect(result.html).toBe(html);
      expect(result.warnings).toContain('Manual migration required for fxLayoutGap');
      expect(transformTemplate(result.html, prefix)).toEqual(result);
    }
  });

  it.each([
    ['fxLayout="row" fxLayoutGap="8px"', `class="{{ wide ? 'px-2' : 'px-4' }}"`, 'gap-2'],
    ['fxLayout="row" fxLayoutGap="8px"', '[class.active]="active"', 'gap-2'],
    ['fxLayout="row wrap" fxLayoutGap="8px"', 'class="gap-8"', '[&>*:not(:last-child)]:mr-2'],
  ])('allows independent classes with %s and %s', (layout, attribute, token) => {
    const result = transformTemplate(`<div ${layout} ${attribute}><i>A</i><i>B</i></div>`);
    expect(result.html).toContain(token);
    expect(result.warnings).toEqual([]);
    expect(transformTemplate(result.html)).toEqual(result);
  });
});
