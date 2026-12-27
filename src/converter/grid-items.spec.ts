import { transformTemplate } from './transform';

describe('grid item placement and self-alignment', () => {
  it.each([
    ['gdArea="page-header"', '[grid-area:page-header]'],
    ['gdArea="main_side"', '[grid-area:main\\_side]'],
    ['gdArea="1 / 2 / span 2 / -1"', '[grid-area:1/2/span_2/-1]'],
    ['gdColumn="1 / 3"', 'col-[1/3]'],
    ['gdColumn="span 2"', 'col-[span_2]'],
    ['gdRow="title / footer"', 'row-[title/footer]'],
    ['gdRow="auto"', 'row-auto'],
    ['gdArea', '[grid-area:auto]'],
    ['gdColumn gdRow', 'col-auto row-auto'],
    ['gdGridAlign', 'justify-self-stretch self-stretch'],
    ['gdGridAlign="center"', 'justify-self-center self-stretch'],
    ['gdGridAlign="start end"', '[justify-self:start] [align-self:end]'],
    ['gdGridAlign.xs="stretch center"', 'xs:justify-self-stretch xs:self-center'],
    ['gdGridAlign="center end" gdColumn="1 / -1" gdRow="2"', 'col-[1/-1] row-[2] justify-self-center [align-self:end]'],
  ])('maps %s without creating a grid container', (attrs, tokens) => {
    const input = `<i class="existing" ${attrs}></i>`;
    const html = `<i class="existing ${tokens}"></i>`;
    expect(transformTemplate(input)).toEqual({ html, warnings: [] });
    expect(transformTemplate(html)).toEqual({ html, warnings: [] });
  });

  it.each([
    ['gdArea', 'main', 'header', '[grid-area:main] xs:[grid-area:header]'],
    ['gdColumn', '1 / -1', 'auto', 'col-[1/-1] xs:col-auto'],
    ['gdRow', 'span 2', '1', 'row-[span_2] xs:row-[1]'],
    [
      'gdGridAlign',
      'center end',
      'start',
      'justify-self-center [align-self:end] xs:[justify-self:start] xs:self-stretch',
    ],
  ])('resolves %s in either order', (name, base, xs, classes) => {
    const attrs = [`${name}="${base}"`, `${name}.xs="${xs}"`];
    for (const order of [attrs, [...attrs].reverse()]) {
      const result = transformTemplate(`<i ${order.join(' ')}></i>`);
      expect(result).toEqual({ html: `<i class="${classes}"></i>`, warnings: [] });
      expect(transformTemplate(result.html)).toEqual(result);
    }
  });

  it('resolves overlapping grid aliases by screen priority', () => {
    const html = '<i class="sm:col-[2] md:col-[3] lg:col-[2] xl:col-[2]"></i>';
    expect(transformTemplate('<i gdColumn.md="3" gdColumn.gt-xs="2"></i>')).toEqual({ html, warnings: [] });
  });

  it.each([
    ['gdArea="main"', '[gdArea.xs]="area"'],
    ['gdColumn="2"', 'bind-gdColumn.sm="column"'],
    ['gdRow="1"', 'gdRow.md="{{selection}}"'],
    ['gdGridAlign="center"', 'gdGridAlign.unknown="start"'],
    ['gdColumn="1 / 2 / 3"', 'gdColumn.md="3"'],
    ['gdColumn="span -2"', 'gdColumn.md="3"'],
    ['gdRow="0"', 'gdRow.xs="1"'],
    ['gdArea="1 / / 3"', 'gdArea.md="header"'],
    ['gdArea="bar; color:red"', 'gdArea.sm="foo"'],
    ['gdArea="var(--area)"', 'gdArea.xs="main"'],
    ['gdGridAlign="space-between"', 'gdGridAlign.xs="end"'],
    ['gdGridAlign="center  start"', 'gdGridAlign.xs="end"'],
    ['gdArea="header"', 'gdColumn="1"'],
    ['gdRow="1"', 'data-bind-gdArea.xs="area"'],
    ['gdGridAlign.xs="start"', '[fxFlexAlign]="align"'],
    ['gdGridAlign="start"', 'fxFlexAlign="center"'],
    ['[gdGridAlign]="position"', 'fxFlexAlign="end"'],
    ['gdColumn="span 2"', '[style.gridColumnStart]="line"'],
    ['gdRow="1 / 2"', 'style="grid-area:cover"'],
    ['gdArea="main"', 'class="sm:-col-start-2"'],
    ['gdColumn="2"', 'class="[grid-column-end:3]"'],
    ['gdRow="3"', '[class.row-span-2]="active"'],
    ['gdGridAlign="center"', 'class="justify-self-end"'],
    ['gdGridAlign="center"', 'style="place-self:start"'],
    ['gdArea="main"', '[ngClass]="classes"'],
    ['gdRow="2"', '[ngStyle.xs]="styles"'],
  ])('keeps competing or unsupported inputs together for %s and %s', (first, second) => {
    for (const attrs of [first + ' ' + second, second + ' ' + first]) {
      const html = `<i ${attrs}></i>`;
      const result = transformTemplate(html);
      expect(result.html).toBe(html);
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(transformTemplate(result.html)).toEqual(result);
    }
  });

  it('still converts the independent axis when an unsupported value blocks one', () => {
    const input = '<i [gdRow]="line" gdRow.sm="1" gdColumn="span 2"></i>';
    const result = transformTemplate(input);
    expect(result.html).toBe('<i [gdRow]="line" gdRow.sm="1" class="col-[span_2]"></i>');
    expect(result.warnings).toEqual([
      'Manual migration required for [gdRow]',
      'Manual migration required for gdRow.sm',
    ]);
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    [3, 'tw-', 'xs:tw-col-[1/3] xs:tw-justify-self-center xs:[align-self:end]'],
    [4, 'tw', 'tw:xs:col-[1/3] tw:xs:justify-self-center tw:xs:[align-self:end]'],
  ] as const)('uses the Tailwind %i prefix convention', (major, prefix, classes) => {
    const input = '<i gdColumn.xs="1 / 3" gdGridAlign.xs="center end"></i>';
    const result = transformTemplate(input, { major, prefix });
    expect(result).toEqual({ html: `<i class="${classes}"></i>`, warnings: [] });
    expect(transformTemplate(result.html, { major, prefix })).toEqual(result);
  });
});

describe('grid items with independent display inputs', () => {
  it.each(['gdArea="main"', 'gdColumn.xs="1"', 'gdRow="span 2"', 'gdGridAlign="center"'])(
    'migrates %s and a visibility binding in the same pass',
    item => {
      for (const attrs of [`${item} [fxHide]="hidden"`, `[fxHide]="hidden" ${item}`]) {
        const result = transformTemplate(`<div ${attrs}></div>`);
        expect(result.html).toContain('[class.hidden]');
        expect(result.warnings).toEqual([]);
        expect(transformTemplate(result.html)).toEqual(result);
      }
    },
  );

  it.each([
    ['gdArea="card" fxLayout="column"', 'flex flex-col [grid-area:card]'],
    ['fxLayout="column" gdArea="card"', 'flex flex-col [grid-area:card]'],
    ['gdColumn="1"', 'col-[1] flex'],
  ])('allows %s to contain flex items', (attrs, classes) => {
    const input = `<div ${attrs}><i fxFlex></i></div>`;
    const html = `<div class="${classes}"><i class="flex-1"></i></div>`;
    expect(transformTemplate(input)).toEqual({ html, warnings: [] });
    expect(transformTemplate(html)).toEqual({ html, warnings: [] });
  });
});
