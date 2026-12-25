import { transformTemplate } from './transform';

describe('grid containers', () => {
  it.each([
    ['gdAlignColumns', '[align-content:start] items-stretch'],
    ['gdAlignColumns="space-between end"', 'content-between [align-items:end]'],
    ['gdAlignColumns="center start"', 'content-center [align-items:start]'],
    ['gdAlignRows="end"', '[justify-content:end] justify-items-stretch'],
    ['gdAlignRows="space-evenly center"', 'justify-evenly justify-items-center'],
    ['gdAlignRows="stretch start"', 'justify-stretch justify-items-start'],
    ['gdAuto', 'grid-flow-row'],
    ['gdAuto="column"', 'grid-flow-col'],
    ['gdAuto="dense"', 'grid-flow-dense'],
    ['gdAuto="row dense"', 'grid-flow-row-dense'],
    ['gdAuto="column dense"', 'grid-flow-col-dense'],
    ['gdAreas="head head | nav . | nav main"', "[grid-template-areas:'head_head'_'nav_.'_'nav_main']"],
    ['gdAreas="side_bar main-view"', String.raw`[grid-template-areas:'side\_bar_main-view']`],
  ])('supports %s as a base or breakpoint owner with gdInline', (input, classes) => {
    const responsive = input.replace(/^\w+/, '$&.xs');
    const tokens = classes
      .split(' ')
      .map(token => 'xs:' + token)
      .join(' ');
    for (const [attrs, expected] of [
      [input, 'grid ' + classes],
      [responsive + ' gdInline', 'xs:inline-grid ' + tokens],
      ['gdInline ' + responsive, 'xs:inline-grid ' + tokens],
    ]) {
      const result = transformTemplate(`<div class="card" ${attrs}></div>`);
      expect(result).toEqual({ html: `<div class="card ${expected}"></div>`, warnings: [] });
      expect(transformTemplate(result.html)).toEqual(result);
    }
  });

  it('resolves overlapping auto flow aliases in either order', () => {
    const attrs = ['gdAuto="row"', 'gdAuto.gt-xs="column"', 'gdAuto.md="dense"'];
    const html =
      '<div class="grid grid-flow-row sm:grid sm:grid-flow-col md:grid md:grid-flow-dense lg:grid lg:grid-flow-col xl:grid xl:grid-flow-col"></div>';
    for (const inputs of [attrs.join(' '), attrs.reverse().join(' ')]) {
      expect(transformTemplate(`<div ${inputs}></div>`)).toEqual({ html, warnings: [] });
      expect(transformTemplate(html)).toEqual({ html, warnings: [] });
    }
  });

  it('keeps area names outside the conditional inline display binding', () => {
    const result = transformTemplate(
      `<div gdAreas="main | foot" [gdInline]="inline" gdAuto="row" gdAuto.sm="dense"></div>`,
    );
    expect(result.html).toContain(`class="[grid-template-areas:'main'_'foot'] grid-flow-row sm:grid-flow-dense"`);
    expect(result.html).toContain(`? 'inline-grid sm:inline-grid' : 'grid sm:grid'`);
    expect(result.warnings).toEqual([]);
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    ['gdAreas="main"', 'gdAuto.xs="row"'],
    ['gdAuto.xs="column"', 'gdAlignRows.md="center"'],
    ['gdColumns="1fr" gdInline', 'gdRows.xs="auto"'],
    ['gdGap.gt-xs="8px" [gdInline]="inline"', 'gdAuto.md="column"'],
    ['gdAuto="column"', 'gdRows.lt-sm="auto" gdRows.gt-xs="1fr"'],
  ])('keeps grid owners with different active ranges for %s and %s', (first, second) => {
    for (const attrs of [first + ' ' + second, second + ' ' + first]) {
      const html = `<div ${attrs}></div>`;
      const result = transformTemplate(html);
      expect(result.html).toBe(html);
      expect(result.warnings.length).toBeGreaterThanOrEqual(2);
      expect(transformTemplate(result.html)).toEqual(result);
    }
  });

  it('converts grid owners with equivalent screen coverage', () => {
    const input = '<div gdAuto.lt-md="row" gdRows.xs="auto" gdRows.sm="1fr"></div>';
    const html =
      '<div class="xs:grid xs:grid-rows-[auto] xs:grid-flow-row sm:grid sm:grid-rows-[1fr] sm:grid-flow-row"></div>';
    expect(transformTemplate(input)).toEqual({ html, warnings: [] });
    expect(transformTemplate(html)).toEqual({ html, warnings: [] });
  });

  it('handles a nested inline grid with its own item placement', () => {
    const input = '<div gdArea="main" gdInline gdAuto="dense"></div>';
    const html = '<div class="inline-grid grid-flow-dense [grid-area:main]"></div>';
    expect(transformTemplate(input)).toEqual({ html, warnings: [] });
    expect(transformTemplate(html)).toEqual({ html, warnings: [] });
  });

  it.each([
    [3, 'tw-', "xs:tw-grid xs:[grid-template-areas:'main'_'foot'] xs:tw-grid-flow-col"],
    [4, 'tw', "tw:xs:grid tw:xs:[grid-template-areas:'main'_'foot'] tw:xs:grid-flow-col"],
  ] as const)('uses the Tailwind %i prefix for named areas and flow', (major, prefix, classes) => {
    const input = '<div gdAuto.xs="column" gdAreas.xs="main | foot"></div>';
    const result = transformTemplate(input, { major, prefix });
    expect(result).toEqual({ html: `<div class="${classes}"></div>`, warnings: [] });
    expect(transformTemplate(result.html, { major, prefix })).toEqual(result);
  });

  it.each([
    'gdAlignColumns="space-between space-evenly"',
    'gdAlignColumns=" center start"',
    'gdAlignRows="center start end"',
    'gdAlignRows="start  end"',
    'gdAuto="dense column"',
    'gdAuto="column  dense"',
    'gdAuto="unknown"',
    'gdAreas="a | b c"',
    'gdAreas="a a | b a"',
    'gdAreas="a . a"',
    'gdAreas="a | | b"',
    'gdAreas="a];color:red"',
    'gdAreas="{{areas}}"',
    '[gdAreas]="layout"',
    '[gdAuto.sm]="flow"',
    'gdAlignColumns.custom="center"',
    'gdAlignRows="center" class="justify-items-start"',
    'gdAuto="dense" [style.gridAutoFlow]="flow"',
    'gdAlignColumns="center" style="place-content: end"',
  ])('keeps affected grid inputs together for %s', attributes => {
    for (const attrs of [`${attributes} gdRows.xs="auto"`, `gdRows.xs="auto" gdInline ${attributes}`]) {
      const html = `<div ${attrs}></div>`;
      const result = transformTemplate(html);
      expect(result.html).toBe(html);
      expect(result.warnings).toContain('Manual migration required for gdRows.xs');
      expect(transformTemplate(result.html)).toEqual(result);
    }
  });
});
