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
    const html = converted('gdColumns="1fr 1fr" gdRows.xs="auto" [gdInline]="inline"');
    expect(html).toContain('grid-cols-[1fr_1fr]');
    expect(html).toContain('xs:grid-rows-[auto]');
    expect(html).toContain('inline-grid');
    expect(html).toContain('[class]=');
    expect(html).not.toContain('gd');
  });

  it('converts gdInline with a literal owner in either order', () => {
    expect(converted('gdInline gdColumns="1fr"')).toBe('<div class="inline-grid grid-cols-[1fr]"></div>');
    expect(converted('gdColumns="1fr" gdInline="false"')).toBe('<div class="grid grid-cols-[1fr]"></div>');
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
});
