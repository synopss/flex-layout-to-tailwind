import { transformTemplate } from './transform';

describe('layout dependencies across elements', () => {
  it.each([
    '[fxLayout]="direction"',
    'fxLayout="row" [fxLayout.xs]="direction"',
    'fxLayout.xs="{{ direction }}"',
    'fxLayout="column" data-bind-fxLayout.md="direction"',
    'fxLayout="custom"',
    'fxLayout.custom="column"',
    'style="display:grid"',
    'fxLayout="column" style="display:grid"',
    'fxLayout="column" class="grid"',
    'class="grid"',
    '[class.flex]="active"',
    'class="{{ mode }}"',
  ])('keeps sizing, offsets and their parent together for %s', attributes => {
    const html = `<section ${attributes}><ng-container><i fxFlex="50" [fxGrow]="grow"></i></ng-container><b fxFlexOffset="8px"></b></section>`;
    const result = transformTemplate(html);
    expect(result.html).toBe(html);
    expect(result.warnings).toContain('Manual migration required for fxFlex');
    expect(result.warnings).toContain('Manual migration required for fxFlexOffset');
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each(['fxFlex="50" [fxGrow]="grow"', '[fxGrow]="grow" fxFlex="50"'])(
    'restores implicit parent display for %s',
    attributes => {
      const result = transformTemplate(
        `<section style="width:320px"><ng-container><i ${attributes}>A</i></ng-container><b fxFlex="50">B</b></section>`,
      );
      expect(result.html).toContain('<section class="flex" style="width:320px"><ng-container>');
      expect(result.html).toContain('max-w-[50%]');
      expect(result.warnings).toEqual([]);
      expect(transformTemplate(result.html)).toEqual(result);
    },
  );

  it.each([
    '<section><i *ngIf="shown" fxFlex="50"></i><div>A</div><div>B</div></section>',
    '<div><ng-container *ngIf="shown"><i fxFlex></i></ng-container></div>',
    '<div>@if (shown) {<i fxFlex></i>}</div>',
    '<div fxLayout="row" fxLayout.xs="column"><i style="flex:none" fxFlex="50"></i><i fxFlex="100"></i></div>',
    '<div fxLayout="row" fxLayout.xs="column"><i [fxFlex]="size"></i><b fxFlexOffset="8px"></b></div>',
    '<section fxLayout="column" fxLayout.gt-xs="row" fxLayout.md="column" fxLayoutAlign="unsupported"><i fxFlex="50"></i></section>',
    '<div fxLayout="row" fxLayout.xs="column"><div fxLayout="column" fxFlex><b [fxFlex]="size"></b></div></div>',
  ])('does not split a layout group that still needs Angular in %s', input => {
    const result = transformTemplate(input);
    expect(result.html).toBe(input);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('limits implicit display to the active ranges of responsive-only children', () => {
    const input = '<div><i fxFlex.md="50"></i><b fxFlexOffset.xs="10px"></b></div>';
    const result = transformTemplate(input);
    expect(result.html).toContain('<div class="md:flex xs:flex">');
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('leaves the parent alone if its only selector cannot migrate', () => {
    const input = '<article><i [fxFlex]="size"></i></article>';
    expect(transformTemplate(input).html).toBe(input);
  });

  it('respects prefixed existing display utilities and applies prefixes to inferred flex parents', () => {
    const setting = { major: 4, prefix: 'tw' } as const;
    const input = '<div class="outer"><i fxFlex></i></div><div class="tw:inline-flex"><b fxFlex></b></div>';
    const html =
      '<div class="outer tw:flex"><i class="tw:flex-1"></i></div><div class="tw:inline-flex"><b class="tw:flex-1"></b></div>';
    expect(transformTemplate(input, setting)).toEqual({ html, warnings: [] });
    expect(transformTemplate(html, setting)).toEqual({ html, warnings: [] });
  });
});

describe('static tokens in interpolated class attributes', () => {
  it.each([
    "{{ active ? 'panel flex highlight' : 'panel' }}",
    "{{ active ? '}} flex column' : 'panel' }}",
    "flex{{ suffix }} {{ active ? 'a flex-col b' : '' }}",
  ])('does not count conditional utilities in %s', classes => {
    const input = `<div class="${classes}" fxLayout="column"></div>`;
    const html = `<div class="${classes} flex flex-col"></div>`;
    expect(transformTemplate(input)).toEqual({ html, warnings: [] });
    expect(transformTemplate(html)).toEqual({ html, warnings: [] });
  });

  it('retains existing spacing and avoids duplicating unconditional utilities', () => {
    const input = `<div class="flex  {{ active ? 'x gap-x-[10%] y' : 'x' }}" fxLayout="row" fxLayoutGap="10%"></div>`;
    const html = `<div class="flex  {{ active ? 'x gap-x-[10%] y' : 'x' }} flex-row gap-x-[10%]"></div>`;
    expect(transformTemplate(input)).toEqual({ html, warnings: [] });
    expect(transformTemplate(html)).toEqual({ html, warnings: [] });
  });
});
