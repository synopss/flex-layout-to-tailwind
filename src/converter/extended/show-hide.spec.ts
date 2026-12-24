import { expectValidConversion } from '../../util/test-util';
import { transformTemplate } from '../transform';

describe('fxShow and fxHide directive migration', () => {
  it('restores a span’s native inline display after hiding it at the base breakpoint', () => {
    const result = transformTemplate('<span fxHide fxShow.xs>abc</span>');
    expect(result).toEqual({ html: '<span class="hidden xs:[display:revert]">abc</span>', warnings: [] });
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('should convert fxShow with no value', () => {
    expectValidConversion(`<div fxShow></div>`, '[display:revert]');
  });

  it('should convert fxShow with empty value', () => {
    expectValidConversion(`<div fxShow=""></div>`, '[display:revert]');
  });

  it('should convert fxHide with no value', () => {
    expectValidConversion(`<div fxHide></div>`, 'hidden');
  });

  it('should convert fxHide with empty value', () => {
    expectValidConversion(`<div fxHide=""></div>`, 'hidden');
  });

  it('should convert fxShow="false"', () => {
    expectValidConversion(`<div fxShow="false"></div>`, 'hidden');
  });

  it('should convert fxHide="false"', () => {
    expectValidConversion(`<div fxHide="false"></div>`, '[display:revert]');
  });

  it('should convert fxShow with breakpoint', () => {
    expectValidConversion(`<div fxShow.xs></div>`, 'xs:[display:revert]');
  });

  it('should convert fxHide with breakpoint', () => {
    expectValidConversion(`<div fxHide.xs></div>`, 'xs:hidden');
  });
});

describe('restoring an existing display', () => {
  it.each([
    ['fxHide.xs', 'xs:!hidden'],
    ['fxShow fxHide.xs', 'xs:!hidden'],
    ['fxHide fxShow.xs', '!hidden xs:!inline-block'],
    ['fxShow.xs fxHide', '!hidden xs:!inline-block'],
    ['fxHide fxShow.xs fxLayout="row"', '!hidden flex-row xs:!flex'],
  ])('restores display after %s without rewriting the inline declaration', (attrs, classes) => {
    const style = 'style="color:red; display: inline-block; margin:0"';
    const result = transformTemplate(`<span ${style} ${attrs}>hi</span>`);
    expect(result).toEqual({ html: `<span ${style} class="${classes}">hi</span>`, warnings: [] });
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each(['inline', 'inline-block', 'inline-grid', 'inline-flex', 'block', 'grid', 'flex'])(
    'retains the existing %s utility when showing again',
    mode => {
      const result = transformTemplate(`<span class="tag ${mode}" fxHide fxShow.xs></span>`);
      expect(result).toEqual({ html: `<span class="tag ${mode} !hidden xs:!${mode}"></span>`, warnings: [] });
      expect(transformTemplate(result.html)).toEqual(result);
    },
  );

  it('respects inline display:none even on a visible element', () => {
    expect(transformTemplate('<span style="display:none" fxShow></span>')).toEqual({
      html: '<span style="display:none"></span>',
      warnings: [],
    });
  });

  it.each([
    'style="display:var(--display)"',
    'style="display:{{mode}}"',
    'style="display:none;display:inline"',
    'class="inline-block flex"',
    'class="!inline-block"',
    'class="[display:table]"',
  ])('reports unresolved display conflicts for %s', attributes => {
    const html = `<span ${attributes} fxHide fxShow.xs>hi</span>`;
    const result = transformTemplate(html);
    expect(result.html).toBe(html);
    expect(result.warnings).toHaveLength(2);
  });
});

describe('boolean visibility bindings', () => {
  it.each([
    ['[fxHide]="busy"', "![false, 0, 'false', null, undefined].includes(busy)"],
    ['bind-fxHide="state.busy"', "![false, 0, 'false', null, undefined].includes(state.busy)"],
    ['data-[fxShow]="state?.ready"', "[false, 0, 'false', null, undefined].includes(state?.ready)"],
    ['data-bind-fxShow="ready()"', "[false, 0, 'false', null, undefined].includes(ready())"],
    ['[fxShow]="!busy"', '!(!busy)'],
    ['[fxShow]=\'mode === "open"\'', '!(mode === &quot;open&quot;)'],
  ])('migrates %s to a hidden class binding', (input, expression) => {
    const result = transformTemplate(`<span class="tag" ${input}>Hi</span>`);
    expect(result).toEqual({ html: `<span class="tag" [class.hidden]="${expression}">Hi</span>`, warnings: [] });
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    'fxShow.xs',
    '[fxShow.xs]="show"',
    '[fxLayout]="mode"',
    'fxLayout="row"',
    'gdRows="1fr"',
    'class="flex"',
    'style="display:block"',
    '[class.hidden]="other"',
    'data-bind-class.hidden="other"',
    '[class]="classes"',
    '[ngClass]="classes"',
    '[style.display]="mode"',
    '[ngStyle]="styles"',
    'class="{{classes}}"',
    'class.hidden="{{other}}"',
    'style.display="{{mode}}"',
  ])('keeps bound visibility together with %s', attributes => {
    const html = `<span [fxHide]="busy" ${attributes}></span>`;
    const result = transformTemplate(html);
    expect(result.html).toBe(html);
    expect(result.warnings).toContain('Manual migration required for [fxHide]');
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it('does not convert a data-prefixed input when a style would override hidden', () => {
    const html = '<span data-[fxHide]="busy" style="display:inline"></span>';
    expect(transformTemplate(html)).toEqual({ html, warnings: ['Manual migration required for data-[fxHide]'] });
  });

  it.each(["'false'", "''", 'state | async', "busy ? 'false' : ''"])(
    'leaves coercion of %s to Flex-Layout',
    expression => {
      const html = `<span [fxHide]="${expression}"></span>`;
      expect(transformTemplate(html)).toEqual({ html, warnings: ['Manual migration required for [fxHide]'] });
    },
  );

  it.each([
    [3, 'tw-', 'tw-inline-block !tw-hidden xs:!tw-inline-block', 'tw-hidden'],
    [4, 'tw', 'tw:inline-block tw:!hidden tw:xs:!inline-block', 'tw:hidden'],
  ] as const)('uses the Tailwind %i prefix and detects binding collisions', (major, prefix, classes, hidden) => {
    const options = { major, prefix };
    const mode = classes.split(' ')[0];
    const input = `<span class="${mode}" fxHide fxShow.xs></span><i [fxShow]="ready"></i>`;
    const result = transformTemplate(input, options);
    expect(result).toEqual({
      html: `<span class="${classes}"></span><i [class.${hidden}]="[false, 0, 'false', null, undefined].includes(ready)"></i>`,
      warnings: [],
    });
    expect(transformTemplate(result.html, options)).toEqual(result);
    const conflict = `<span [fxHide]="busy" [class.${hidden}]="other"></span>`;
    expect(transformTemplate(conflict, options).html).toBe(conflict);
  });
});
