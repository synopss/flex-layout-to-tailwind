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
    ['fxFlexAlign="start"', '[style.alignSelf]="align"'],
    ['fxFlexAlign="start"', 'class="self-center"'],
    ['fxFlexFill', 'class="w-8"'],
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

  it('keeps only the competing directives when the class list is static', () => {
    const input = '<i class="tw:xs:order-3" fxFlexAlign="center" fxFlexOrder="2"></i>';
    const prefix = { major: 4, prefix: 'tw' } as const;
    const result = transformTemplate(input, prefix);
    expect(result.html).toBe('<i class="tw:xs:order-3 tw:self-center" fxFlexOrder="2"></i>');
    expect(transformTemplate(result.html, prefix)).toEqual(result);
  });
});
