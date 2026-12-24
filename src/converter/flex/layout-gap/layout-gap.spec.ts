import { expectValidConversion } from '../../../util/test-util';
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
    expectValidConversion(`<div fxLayout="row" ${attribute}></div>`, 'flex flex-row' + classes);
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
    expectValidConversion('<div fxLayoutGap.xs="8px" fxLayout.xs="row"></div>', 'xs:flex xs:flex-row xs:gap-2');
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

describe('inline styles competing with gap utilities', () => {
  it.each([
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
      'flex flex-row xs:gap-x-[10%]',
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
  [3, 'tw-', 'ngNonBindable class="tw-hidden"'],
  [3, 'tw-', 'class="tw-order-2"'],
  [3, 'tw-', '[class.tw-hidden]="hide"'],
  [3, 'tw-', 'class="[display:none]"'],
  [4, 'tw', '[class.tw:hidden]="hide"'],
  [4, 'tw', 'class="tw:[order:-1]"'],
] as const)('preserves column gaps with prefixed child styles under Tailwind %i', (major, prefix, attributes) => {
  const html = `<div fxLayout="column" fxLayoutGap="10%"><i></i><i ${attributes}></i></div>`;
  const result = transformTemplate(html, { major, prefix });
  expect(result.html).toBe(html);
  expect(result.warnings).toHaveLength(2);
});

describe('gaps between element children', () => {
  it.each([
    'Label',
    '{{ label }}',
    '<ng-container>{{ label }}</ng-container>',
    '<ng-template [ngIf]="shown">Label</ng-template>',
    '<i class="contents"><b>A</b><b>B</b></i>',
    '<i class="xs:[display:contents]"><b>A</b><b>B</b></i>',
    '<i class="[display:var(--mode)]" style="--mode:contents"><b>A</b><b>B</b></i>',
    '<i [class.contents]="flat"><b>A</b><b>B</b></i>',
    '<i style="display:/**/contents"><b>A</b><b>B</b></i>',
    '<i style="display:var(--mode, contents)"><b>A</b><b>B</b></i>',
    '<i [style.display]="display"><b>A</b><b>B</b></i>',
    '@if (show) {Label} @else {<i>Other</i>}',
    '@if (show) {<i>A</i>} @else {{{ label }}}',
    '@for (item of items; track item.id) {<i>{{item.name}}</i>} @empty {None}',
    '@if (show) {<i>A</i>} More',
    '@if (show) {<i>A</i>',
    '}',
  ])('does not add native spacing around %s', child => {
    for (const attrs of ['fxLayout="row" fxLayoutGap="8px"', 'fxLayoutGap.xs="10%" fxLayout="row"']) {
      const html = `<section ${attrs}>${child}<button>Go</button></section>`;
      const result = transformTemplate(html);
      expect(result.html).toBe(html);
      expect(result.warnings).toContainEqual(expect.stringContaining('fxLayoutGap'));
      expect(transformTemplate(result.html)).toEqual(result);
    }
  });

  it.each([
    [undefined, 'style="position:absolute"'],
    [undefined, 'style="position:var(--overlay)"'],
    [undefined, 'style="color:red; POSITION&#58;/**/fixed !important"'],
    [undefined, 'class="absolute"'],
    [undefined, 'class="xs:!fixed"'],
    [undefined, 'class="[position:fixed]"'],
    [undefined, 'class="[position:var(--overlay)]"'],
    [undefined, '[class.absolute]="overlay"'],
    [undefined, 'data-bind-style.position="position"'],
    [undefined, '[style.position]="position"'],
    [undefined, 'style.position="{{position}}"'],
    [{ major: 3, prefix: 'tw-' }, 'class="xs:tw-absolute"'],
    [{ major: 3, prefix: 'tw-' }, 'class="xs:[position:absolute]"'],
    [{ major: 4, prefix: 'tw' }, 'class="tw:xs:fixed!"'],
  ] as const)('keeps margins before an out-of-flow child with prefix %j and %s', (prefix, attribute) => {
    for (const attrs of ['fxLayout="row" fxLayoutGap="8px"', 'fxLayoutGap.xs="10%" fxLayout="row"']) {
      const html = `<section ${attrs}><i fxFlex>A</i><ng-container><b ${attribute}>B</b></ng-container></section>`;
      const result = transformTemplate(html, prefix);
      expect(result.html).toBe(html);
      expect(result.warnings).toContainEqual(expect.stringContaining('fxLayoutGap'));
      expect(transformTemplate(result.html, prefix)).toEqual(result);
    }
  });

  it('still spaces in-flow items and ignores positioned descendants', () => {
    const children = '<i class="relative"><b class="absolute">A</b></i><i style="position:sticky">B</i>';
    const result = transformTemplate(`<div fxLayout="row" fxLayoutGap="8px">${children}</div>`);
    expect(result).toEqual({ html: `<div class="flex flex-row gap-2">${children}</div>`, warnings: [] });
  });

  it.each(['fxLayoutGap="16px grid"', 'fxLayoutGap.xs="8px grid"', '[fxLayoutGap]="gap"'])(
    'keeps nested grid margins on a child with %s',
    attrs => {
      const html = `<div fxLayout="row" fxLayoutGap="8px"><ng-container><i ${attrs}><b>A</b></i></ng-container><i>B</i></div>`;
      const result = transformTemplate(html);
      expect(result.html).toBe(html);
      expect(result.warnings).toContain('Manual migration required for fxLayoutGap');
      expect(transformTemplate(result.html)).toEqual(result);
    },
  );

  it.each([
    '@if (show) {<i>A</i>} @else {<b>B</b>}',
    '@if (enabled) {<i>A</i>} @else if (matches(") {", {id: 1})) {<b>B</b>}',
    '@for (item of items; track item.id) {<i>{{item.name}}</i>} @empty {<b>None</b>}',
    '<ng-container>@for (item of items; track item) {@if (item.active) {<i>{{item}}</i>}}</ng-container>',
    '@let title = getTitle(";"); @if (title) {<i>{{title}}</i>}',
    '@switch (mode) {@case (1) {<i>A</i>} @default {<b>B</b>}}',
  ])('ignores non-rendered control flow around element children in %s', content => {
    const children = `<button>Go</button>${content}`;
    const html = `<section fxLayout="row" fxLayoutGap="8px">${children}</section>`;
    const result = transformTemplate(html);
    expect(result).toEqual({ html: `<section class="flex flex-row gap-2">${children}</section>`, warnings: [] });
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('ignores formatting, comments and text inside flex items', () => {
    const html = '<div fxLayout="row" fxLayoutGap="8px">\n<i>{{label}}</i>\n<!-- note --> <button>Go</button></div>';
    const result = transformTemplate(html);
    expect(result.html).toContain('class="flex flex-row gap-2"');
    expect(result.warnings).toEqual([]);
  });
});
