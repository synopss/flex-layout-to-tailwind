import { transformTemplate } from './transform';

function converted(attributes: string) {
  const result = transformTemplate(`<div ${attributes}></div>`);
  expect(result.warnings).toEqual([]);
  expect(transformTemplate(result.html)).toEqual(result);
  return result.html;
}

describe('grouped Angular inputs', () => {
  it.each([
    'fxFlex="50" [fxGrow]="grow"',
    '[fxGrow]="grow" fxFlex="50"',
    'data-bind-fxGrow="grow" fxFlex="50"',
    'fxFlex="50" fxGrow="{{ grow }}"',
  ])('converts the selector and its input together for %s', attributes => {
    const html = converted(attributes);
    expect(html).not.toContain('fx');
    expect(html).toContain('[style.--fltt-grow]');
    expect(html).toContain('grow-[var(--fltt-grow)]');
    expect(html).toContain('max-w-[50%]');
  });

  it('handles bound factors, zero-dependent constraints and responsive sizes together', () => {
    const html = converted('class="card" fxFlex.xs="50" [fxGrow]="card.grow" fxFlex="100px" [fxShrink]="shrink"');
    expect(html).toContain('class="card ');
    expect(html).toContain('[style.--fltt-shrink]');
    expect(html).toContain('xs:grow-[var(--fltt-grow)]');
    expect(html).toContain('xs:max-w-[50%]');
    expect(html).toContain('[class]=');
    expect(html).not.toContain('fx');
  });

  it('converts both literal outcomes of a bound basis', () => {
    const html = converted(`[fxFlex]="compact ? '100' : '50'"`);
    expect(html).toContain('[class]="compact ?');
    expect(html).toContain('max-w-[100%]');
    expect(html).toContain('max-w-[50%]');
  });

  it('uses a conditional class for an inline grid and its responsive tracks', () => {
    const html = converted('gdColumns="1fr 1fr" gdRows="1fr" gdRows.xs="auto" [gdInline]="inline"');
    expect(html).toContain('grid-cols-[1fr_1fr]');
    expect(html).toContain('xs:grid-rows-[auto]');
    expect(html).toContain('inline-grid');
    expect(html).toContain('[class]=');
    expect(html).not.toContain('gd');
  });

  it.each([
    'gdColumns="1fr" [gdInline]="inline" [class.grid]="showGrid"',
    'gdRows="1fr" gdInline bind-class.inline-grid="inline"',
    'fxLayout="column" [class.flex]="active"',
    'fxLayout="row" [attr.class]="styles"',
  ])('keeps display bindings that override the generated classes for %s', attributes => {
    const html = `<div ${attributes}></div>`;
    const result = transformTemplate(html);
    expect(result.html).toBe(html);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('converts gdInline with a literal owner in either order', () => {
    expect(converted('gdInline gdColumns="1fr"')).toBe('<div class="inline-grid grid-cols-[1fr]"></div>');
    expect(converted('gdColumns="1fr" gdInline="false"')).toBe('<div class="grid grid-cols-[1fr]"></div>');
  });

  it.each([
    [' false ', 'inline-grid'],
    ['&#102;alse', 'grid'],
    ['f&#x61;lse', 'grid'],
    ['&amp;#102;alse', 'inline-grid'],
  ])('uses the exact decoded string for gdInline="%s"', (value, display) => {
    for (const attrs of [`gdInline="${value}" gdColumns="1fr"`, `gdColumns="1fr" gdInline="${value}"`]) {
      expect(converted(attrs)).toBe(`<div class="${display} grid-cols-[1fr]"></div>`);
    }
  });

  it('deduplicates existing utilities that every sizing outcome needs', () => {
    expect(converted('class="grow flex flex-col" fxFlex="50"')).toBe(
      '<div class="grow flex flex-col shrink basis-full max-w-[50%] box-border"></div>',
    );
    expect(converted('[fxFlex]="compact ? 50 : 100" class="grow"')).toContain(
      'class="grow shrink basis-full box-border"',
    );
  });
});

describe('runtime sizing', () => {
  it.each([
    ['[fxGrow]="0"', 'grow shrink'],
    ['[fxGrow]="0.0"', 'grow shrink'],
    [`[fxGrow]="'0'"`, 'grow-0 shrink'],
    ['fxGrow="{{0}}"', 'grow-0 shrink'],
    ['[fxShrink]="0"', 'grow shrink basis-full'],
    [`[fxShrink]="'0'"`, 'grow shrink-0 basis-[50%]'],
  ])('preserves the input setter semantics of %s', (input, factors) => {
    expect(converted(`fxFlex="50" ${input}`)).toContain(factors);
  });

  it('jointly converts bound grow, shrink and a finite choice of bases in either order', () => {
    const html = converted('[fxFlex]="compact ? 100 : 50" [fxGrow]="grow" [fxShrink]="shrink"');
    expect(html).toBe(converted('[fxShrink]="shrink" [fxGrow]="grow" [fxFlex]="compact ? 100 : 50"'));
    expect(html).toContain('max-w-[50%]');
    expect(html).toContain('max-w-[100%]');
    expect(html).not.toContain('fx');
  });

  it('keeps the correct size in each branch when shrink can disable the width cap', () => {
    const html = converted('[fxFlex]="compact ? 100 : 50" [fxShrink]="shrink"');
    const noShrink = "('' + (shrink || '1')) === '0'";
    const compact = `(${noShrink} ? 'basis-full' : 'basis-full max-w-[100%] box-border')`;
    const regular = `(${noShrink} ? 'basis-[50%]' : 'basis-full max-w-[50%] box-border')`;
    expect(html).toContain(`[class]="compact ? ${compact} : ${regular}"`);
  });

  it.each([
    [3, 'tw-', 'tw-grow-', 'xs:tw-max-h-'],
    [4, 'tw', 'tw:grow-', 'tw:xs:max-h-'],
  ] as const)('prefixes dynamic and responsive sizing exactly once for Tailwind %i', (major, prefix, grow, max) => {
    const options = { major, prefix };
    const input =
      '<div fxLayout="row" fxLayout.xs="column"><i class="grow" fxFlex="50" [fxGrow]="grow" [fxShrink]="shrink"></i></div>';
    const result = transformTemplate(input, options);
    expect(result.warnings).toEqual([]);
    expect(result.html).toContain(`class="grow ${grow}[var(--fltt-grow)]`);
    expect(result.html).toContain(`${max}[50%]`);
    expect(transformTemplate(result.html, options)).toEqual(result);
  });

  it('leaves unrelated inline styles intact', () => {
    expect(converted('style="color:red" [fxGrow]="grow" fxFlex="50"')).toContain('style="color:red"');
  });

  it('does not turn a non-ASCII property into a sizing constraint by lowercasing it', () => {
    // The Kelvin sign lowercases to k, but is a distinct character in a CSS property.
    const style = 'style="min-bloc\u212A-size:1em"';
    const html = converted('fxFlex="50" ' + style);
    expect(html).toContain(style);
    expect(html).toContain('max-w-[50%]');
  });
});
