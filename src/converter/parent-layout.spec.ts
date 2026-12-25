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
    'class="inline-flex"',
    'class="flex !flex-col"',
    'class="flex flex-col!"',
    'class="flex [flex-direction:column]"',
    'class="flex sm:flex-col"',
    'class="flex flex-row flex-col"',
    'class="flex [flex-wrap:wrap]"',
    '[className]="mode"',
    'className="{{mode}}"',
    'class.hidden="{{hide}}"',
    'style.display="{{mode}}"',
    'style="/* fallback */ flex-flow:column"',
    'style="display&#58;grid"',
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

  it.each([
    '<div><i fxFlex.md="50"></i><b fxFlexOffset.xs="10px"></b></div>',
    '<div><i fxFlex.xs="50">A</i><b>B</b></div>',
    '<div fxLayout.sm="column"><i fxFlex.lt-lg="50"></i></div>',
    '<div><ng-template [ngIf]="shown"><i fxFlex></i></ng-template></div>',
  ])('retains a stateful implicit layout in %s', html => {
    const result = transformTemplate(html);
    expect(result.html).toBe(html);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('still converts a responsive child when the parent supplies all active ranges', () => {
    const html = '<div fxLayout.lt-md="column"><i fxFlex.xs="50"></i></div>';
    const result = transformTemplate(html);
    expect(result.html).toContain('xs:max-h-[50%]');
    expect(result.warnings).toEqual([]);
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each(['[ngIf]="shown"', 'ngFor [ngForOf]="items"', 'bind-ngIf="shown"', '[ngSwitchCase]="value"'])(
    'links a structural template to its rendered parent for %s',
    directive => {
      const section = `<section fxLayout="row" fxLayout.xs="column"><ng-template ${directive}><ng-container><i [fxFlex]="size"></i></ng-container></ng-template><b fxFlex="50"></b></section>`;
      const result = transformTemplate(section);
      expect(result.html).toBe(section);
      expect(result.warnings).toContain('Manual migration required for fxLayout.xs');
      expect(transformTemplate(result.html)).toEqual(result);
    },
  );

  it.each([
    '<ng-container *ngTemplateOutlet="other"></ng-container>',
    '<ng-container [ngTemplateOutlet]="other"></ng-container>',
    '<ng-template [ngIf]="shown" [ngIfElse]="other"></ng-template>',
    '<i *ngIf="shown; else other"></i>',
  ])('keeps the host and detached view together for %s', outlet => {
    const html = `<section fxLayout="row" fxLayout.xs="column" fxLayoutGap="8px"><i fxFlex="50">A</i>${outlet}</section><ng-template #other><b [fxHide]="hidden">B</b><i [fxFlex]="size"></i></ng-template>`;
    const result = transformTemplate(html);
    expect(result.html).toBe(html);
    expect(result.warnings).toContain('Manual migration required for [fxHide]');
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('keeps visibility and the retained gap together for a local template outlet', () => {
    const html =
      '<div fxLayout="row" fxLayoutGap="8px"><i [fxFlex]="size"></i><ng-template #other><b [fxHide]="hidden"></b></ng-template><ng-container *ngTemplateOutlet="other"></ng-container></div>';
    expect(transformTemplate(html).html).toBe(html);
  });

  it('resolves decoded parent utilities without changing the source class', () => {
    const result = transformTemplate('<div class="flex flex-&#99;ol"><i fxFlex="50"></i></div>');
    expect(result.html).toContain('class="flex flex-&#99;ol"');
    expect(result.html).toContain('max-h-[50%]');
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('resolves a known column through a structural template', () => {
    const html = '<div fxLayout="column"><ng-template [ngIf]="shown"><i fxFlex="50"></i></ng-template></div>';
    const result = transformTemplate(html);
    expect(result.html).toContain('max-h-[50%]');
    expect(result.warnings).toEqual([]);
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each(['[fxHide]="hidden"', 'data-bind-fxShow="shown"', 'fxHide.xs', 'fxFlexOrder="2"'])(
    'restores %s when a retained flex item keeps the parent gap',
    directive => {
      for (const gap of ['fxLayoutGap="8px"', 'fxLayoutGap.md="8px grid"']) {
        const section = `<section fxLayout="row" ${gap}><i [fxFlex]="size">A</i><ng-container><b ${directive}>B</b></ng-container></section>`;
        const result = transformTemplate(section + '<i fxHide></i>');
        expect(result.html).toBe(section + '<i class="hidden"></i>');
        expect(result.warnings).toContain('Manual migration required for ' + directive.split('=')[0]);
        expect(transformTemplate(result.html)).toEqual(result);
      }
    },
  );

  it('propagates gap restoration through nested structural children', () => {
    const section =
      '<section fxLayout="row" fxLayoutGap="8px"><i [fxFlex]="size"></i><ng-template [ngIf]="shown"><b [fxHide]="hidden" fxLayout="column" fxLayoutGap="4px"><i fxFlex="50"></i><i [fxShow]="shown"></i></b></ng-template></section>';
    expect(transformTemplate(section).html).toBe(section);
  });

  it('leaves the parent alone if its only selector cannot migrate', () => {
    const input = '<article><i [fxFlex]="size"></i></article>';
    expect(transformTemplate(input).html).toBe(input);
  });

  it('keeps implicit inline-flex sizing but migrates explicitly inline layouts', () => {
    const prefix = { major: 3, prefix: 'tw-' } as const;
    const retained = '<div class="tw-inline-flex"><b fxFlexOffset="8px"></b></div>';
    const html = retained + '<div fxLayout="row inline"><b fxFlex></b></div>';
    const result = transformTemplate(html, prefix);
    expect(result.html).toBe(retained + '<div class="tw-inline-flex tw-flex-row"><b class="tw-flex-1"></b></div>');
    expect(result.warnings).toEqual(['Manual migration required for fxFlexOffset']);
    expect(transformTemplate(result.html, prefix)).toEqual(result);
  });

  it('respects prefixed existing display utilities and applies prefixes to inferred flex parents', () => {
    const setting = { major: 4, prefix: 'tw' } as const;
    const input = '<div class="outer"><i fxFlex></i></div><div class="tw:inline-flex"><b fxFlex></b></div>';
    const html =
      '<div class="outer tw:flex"><i class="tw:flex-1"></i></div><div class="tw:inline-flex"><b fxFlex></b></div>';
    const warnings = ['Manual migration required for fxFlex'];
    expect(transformTemplate(input, setting)).toEqual({ html, warnings });
    expect(transformTemplate(html, setting)).toEqual({ html, warnings });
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
    const input = `<div class="flex  {{ active ? 'x px-2 y' : 'x' }}" fxLayout="row" fxLayoutGap="10%"></div>`;
    const html = `<div class="flex  {{ active ? 'x px-2 y' : 'x' }} flex-row gap-x-[10%]"></div>`;
    expect(transformTemplate(input)).toEqual({ html, warnings: [] });
    expect(transformTemplate(html)).toEqual({ html, warnings: [] });
  });
});
