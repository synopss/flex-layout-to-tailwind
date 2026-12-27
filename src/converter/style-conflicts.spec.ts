import { transformTemplate } from './transform';

describe('styles previously overridden by Flex-Layout', () => {
  it.each([
    ['fxFlexOrder="3"', '[className]="label"'],
    ['fxFlexAlign="center"', 'data-bind-attr.class="label"'],
    ['fxFill', 'className="{{label}}"'],
    ['fxFlexOffset.xs="10"', '[attr.class]="label"'],
    ['fxFlexOffset="8px"', 'style="margin-left:40px"'],
    ['fxFlexOffset="8px" fxFlexOffset.xs="4px"', 'class="ml-8"'],
    ['fxFlexOrder="2" fxFlexOrder.md="1"', '[class.order-2]="active"'],
    ['fxFlexOrder="2"', 'style="order:8"'],
    ['fxFlexOrder="2"', '[ngClass]="classes"'],
    ['fxFlexOrder="2" fxFlexOrder.md="1"', `[ngClass.xs]="'order-9'"`],
    ['fxFlexOrder="2"', 'data-bind-ngStyle.gt-xs="styles"'],
    ['fxFlexAlign="start"', '[ngStyle.xs]="styles"'],
    ['fxFlexAlign="start"', 'ngClass.sm="self-end"'],
    ['fxFill', 'bind-ngClass.md="classes"'],
    ['fxFlexFill', '[ngStyle.lt-lg]="styles"'],
    ['fxFlexOrder="2" fxFlexOrder.md="1"', 'class="card {{classes}}"'],
    ['fxFlexAlign="start"', '[class]="classes"'],
    ['fxFlexAlign="start"', 'data-bind-class="classes"'],
    ['fxFill', 'bind-ngClass="classes"'],
    ['fxFill', 'style="margin:20px"'],
    ['fxFlexFill', 'style="margin-right:20px"'],
    ['fxFlexFill', '[style.marginLeft.px]="margin"'],
    ['fxFill', 'fxFlexOffset.xs="10"'],
    ['fxFlexFill', '[fxFlexOffset]="offset"'],
    ['fxFill', 'fxFlex="50px" fxFlex.xs="25"'],
    ['fxFlexFill', '[fxFlex]="compact ? 50 : 100"'],
    ['fxFill', 'fxFlex="50" [fxGrow]="grow"'],
    ['fxFlexAlign="start"', '[style.alignSelf]="align"'],
    ['fxFlexAlign="start"', 'class="self-center"'],
    ['fxFlexFill', 'class="w-8"'],
    ['fxFlexFill', 'class="hover:block-10"'],
    ['fxFill', 'class="xs:inline-auto"'],
    ['fxFill', '[class.min-inline-0]="compact"'],
    ['fxFlexFill', 'class="min-block-8!"'],
    ['fxFill', '[style.minWidth.px]="size"'],
  ])('preserves %s with %s in both orders', (directive, conflict) => {
    for (const attrs of [directive + ' ' + conflict, conflict + ' ' + directive]) {
      const html = `<i ${attrs}></i>`;
      const first = transformTemplate(html);
      expect(first.html).toBe(html);
      expect(first.warnings.length).toBeGreaterThan(0);
      expect(transformTemplate(first.html)).toEqual(first);
    }
  });

  it.each([`[ngClass]="'card'"`, `[class]="'card'"`, '[class.card]="active"', 'class="card ml-4"'])(
    'still migrates independent utilities beside %s',
    classes => {
      const first = transformTemplate(`<i ${classes} fxFlexOrder="2" fxFlexAlign="start" fxFill></i>`);
      expect(first.warnings).toEqual([]);
      expect(first.html).toContain('order-2');
      expect(first.html).toContain('self-start');
      expect(first.html).toContain('min-w-full');
      expect(transformTemplate(first.html)).toEqual(first);
    },
  );

  it('migrates independent utilities beside generated class alternatives', () => {
    const input = '<i [fxFlex]="compact ? 50 : 100" fxFlexOrder="2" fxFlexAlign="end" fxFlexOffset="8px"></i>';
    const result = transformTemplate(input);
    expect(result.html).toContain('[class]="compact ?');
    expect(result.html).toContain('order-2 self-end ml-2');
    expect(result.warnings).toEqual([]);
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('distinguishes prefixed logical sizing utilities from inline display utilities', () => {
    const prefix = { major: 4, prefix: 'tw' } as const;
    const input = '<i class="tw:md:inline-8!" fxFill></i>';
    expect(transformTemplate(input, prefix).html).toBe(input);
    for (const display of ['inline-flex', 'inline-grid', 'inline-block', 'inline-table']) {
      const html = `<i class="tw:${display} tw:md:${display}!" fxFill></i>`;
      const result = transformTemplate(html, prefix);
      expect(result.html).toBe(
        `<i class="tw:${display} tw:md:${display}! tw:h-full tw:w-full tw:min-h-full tw:min-w-full"></i>`,
      );
      expect(result.warnings).toEqual([]);
      expect(transformTemplate(result.html, prefix)).toEqual(result);
    }
  });

  it('keeps only the competing directives when the class list is static', () => {
    const input = '<i class="tw:xs:order-3" fxFlexAlign="center" fxFlexOrder="2"></i>';
    const prefix = { major: 4, prefix: 'tw' } as const;
    const result = transformTemplate(input, prefix);
    expect(result.html).toBe('<i class="tw:xs:order-3 tw:self-center" fxFlexOrder="2"></i>');
    expect(transformTemplate(result.html, prefix)).toEqual(result);
  });
});
