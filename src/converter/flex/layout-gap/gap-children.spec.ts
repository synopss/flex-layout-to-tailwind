import { transformTemplate } from '../../transform';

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
