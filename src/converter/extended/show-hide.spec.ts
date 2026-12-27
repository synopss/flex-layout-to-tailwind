import { expectDivClasses } from '../../util/test-util';
import { transformTemplate } from '../transform';

describe('display conflicts without a sizing child', () => {
  it.each([
    ['fxLayout="row" fxLayoutGap="8px"', 'class="hidden"'],
    ['fxLayout="row"', 'class="grid"'],
    ['fxLayout="row"', 'class="inline-flex"'],
    ['fxLayout="row"', 'class="xs:flex-col"'],
    ['fxLayout="row"', 'class="flex&#45;col"'],
    ['fxLayout="row"', 'class="card {{ layoutClasses }}"'],
    ['fxLayout="row"', 'gdColumns="1fr"'],
    ['fxLayout="row"', 'class="[flex-direction:column]"'],
    ['fxLayout="row"', `class="{{ active ? 'grid' : 'tag' }}"`],
    ['fxLayout="column"', '[class.flex-col]="false"'],
    ['fxLayout="row wrap"', 'data-bind-class.flex-wrap="enabled"'],
    ['fxLayout="row wrap"', 'class="flex-nowrap"'],
    ['fxLayout="row"', 'style="/* fallback */ display: grid"'],
    ['fxLayout="column"', 'style="flex-direction /**/:row"'],
    ['fxLayout="column"', 'style="flex-flow&#58; row wrap"'],
    ['fxLayout.xs="row"', '[style.flexWrap]="wrap"'],
    ['fxLayoutAlign="center"', '[style.display]="mode"'],
    ['fxLayoutAlign="center"', '[style.justifyContent]="mode"'],
    ['fxLayoutAlign.xs="center"', 'style="align-items:stretch"'],
    ['fxLayoutAlign="center"', 'class="justify-end"'],
    ['fxLayoutAlign="center"', '[class.items-center]="active"'],
    ['fxLayoutAlign="center"', 'style="display&#58;none"'],
    ['fxLayout="row"', 'bind-style.flex-direction="direction"'],
    ['fxLayout="row"', '[className]="label"'],
    ['fxLayout="row"', '[ngClass]="classes"'],
    ['fxLayout="row"', 'data-[class]="classes"'],
    ['fxHide', '[className]="label"'],
    ['fxShow.xs', 'className="{{label}}"'],
    ['[fxHide]="busy"', 'data-bind-className="label"'],
    ['gdAlignRows="center start"', 'class="justify-items-end"'],
    ['gdAlignColumns="space-between"', '[style.alignContent]="position"'],
    ['gdAlignRows="start"', 'style="justify-items:start"'],
    ['gdAuto="column"', 'class="xs:grid-flow-row"'],
    ['gdAreas="main"', 'class="[grid-template-areas:inherit]"'],
    ['gdAreas="main"', 'fxLayout="row"'],
    ['gdAuto="row"', 'class="flex"'],
    ['gdAuto="column"', 'fxHide.xs'],
    ['gdAuto="row"', `class="{{ active ? runtime : 'normal' }}"`],
    ['gdAuto="column"', 'style="all:initial"'],
    ['gdAreas="main" gdInline', 'class="[all:initial]"'],
    ['gdGridAlign="center"', 'style="all:initial"'],
    ['gdColumn="2"', '[style.all]="reset"'],
    ['gdArea="main"', 'class="xs:[all:initial]"'],
    ['fxHide.print', '[style.all]="reset"'],
    ['fxShow.print', 'class="[all:initial]"'],
    ['fxLayout.xs="row"', 'fxShow.print'],
    ['fxLayoutAlign.sm="center"', 'fxHide fxShow.print'],
    ['gdAuto="row"', 'fxHide fxShow.print'],
    ['gdColumns="1fr"', 'fxHide fxHide.sm="false"'],
    ['gdAreas="main"', 'fxHide.print'],
    ['gdAlignRows="center"', 'fxHide'],
    ['gdRows.md="auto"', 'fxShow'],
    ['fxHide.print', 'fxShow.print'],
    ['fxShow.xs', 'fxHide.xs'],
    ['gdColumns="1fr"', 'class="flex"'],
    ['gdColumns="1fr"', 'class="grid-cols-2"'],
    ['gdRows="1fr"', 'style="display /**/:flex"'],
    ['gdGap="8px"', '[style.rowGap.px]="size"'],
    ['gdColumns="1fr" gdInline="false"', 'class="inline-grid"'],
    ['gdColumns="1fr" gdInline', 'class="grid"'],
    ['gdColumns="1fr" [gdInline]="inline"', 'class="inline-grid"'],
    ['gdRows="1fr" gdInline', '[style.display]="display"'],
    ['gdRows="1fr" gdInline', '[attr.class]="label"'],
  ])('preserves %s with %s in either order', (directives, conflict) => {
    for (const attrs of [`${directives} ${conflict}`, `${conflict} ${directives}`]) {
      const input = `<section ${attrs}><i>A</i><i>B</i></section>`;
      const result = transformTemplate(input);
      expect(result.html).toBe(input);
      expect(result.warnings.length).toBeGreaterThan(0);
      expect(transformTemplate(result.html)).toEqual(result);
    }
  });

  it.each([
    [3, 'tw-', 'class="tw-flex-col"'],
    [3, 'tw-', 'class="xs:!tw-flex-nowrap"'],
    [4, 'tw', 'class="tw:xs:flex-col!"'],
    [4, 'tw', '[class.tw:flex-row]="active"'],
  ] as const)(
    'protects the layout and its children on Tailwind %i with prefix %s and %s',
    (major, prefix, conflict) => {
      const options = { major, prefix };
      const input = `<div ${conflict} fxLayout="row wrap"><i fxFlex="50"></i></div>`;
      const result = transformTemplate(input, options);
      expect(result.html).toBe(input);
      expect(result.warnings).toContain('Manual migration required for fxLayout');
      expect(transformTemplate(result.html, options)).toEqual(result);
    },
  );

  it.each([
    ['class="flex flex-col" fxLayout="column wrap"', 'class="flex flex-col flex-wrap"'],
    ['class="inline-grid" gdInline gdRows="1fr"', 'class="inline-grid grid-rows-[1fr]"'],
    ['style="/* display:none */ color:red" fxLayout="row"', 'class="flex flex-row"'],
    ['[class.active]="active" fxLayout="row"', 'class="flex flex-row"'],
    ['[style.width.px]="size" fxLayout="column"', 'class="flex flex-col"'],
    ['style="display /**/ &#58; inline-block" fxHide fxShow.xs', 'class="!hidden xs:!inline-block"'],
  ])('allows compatible styles for %s', (attrs, classes) => {
    const result = transformTemplate(`<section ${attrs}></section>`);
    expect(result.html).toContain(classes);
    expect(result.warnings).toEqual([]);
    expect(transformTemplate(result.html)).toEqual(result);
  });
});

describe('fxShow and fxHide directive migration', () => {
  it('restores a span’s native inline display after hiding it at the base breakpoint', () => {
    const result = transformTemplate('<span fxHide fxShow.xs>abc</span>');
    expect(result).toEqual({ html: '<span class="hidden xs:[display:revert]">abc</span>', warnings: [] });
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    ['fxShow', '[display:revert]'],
    ['fxShow=""', '[display:revert]'],
    ['fxHide', 'hidden'],
    ['fxHide=""', 'hidden'],
    ['fxShow="false"', 'hidden'],
    ['fxHide="false"', '[display:revert]'],
    ['fxShow.xs', 'xs:[display:revert]'],
    ['fxHide.xs', 'xs:hidden'],
    ['fxHide.print', 'print:hidden'],
    ['fxShow.print="false"', 'print:hidden'],
    ['fxHide.print="false"', 'print:[display:revert]'],
    ['fxHide fxShow.print', 'hidden print:[display:revert]'],
    ['fxShow.print fxHide fxLayout="row"', 'hidden flex-row print:flex'],
  ])('converts %s to %s', (attributes, classes) => {
    expectDivClasses(attributes, classes);
  });
});

describe('restoring an existing display', () => {
  it.each([
    ['fxHide.xs', 'xs:!hidden'],
    ['fxHide.xs fxShow.print', 'xs:!hidden print:!inline-block'],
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

describe('print visibility', () => {
  it('keeps print independent of overlapping screen ranges', () => {
    for (const attrs of ['fxHide.gt-xs fxShow.md fxHide.print', 'fxHide.print fxShow.md fxHide.gt-xs']) {
      const result = transformTemplate(`<div ${attrs}></div>`);
      expect(result).toEqual({
        html: '<div class="sm:hidden md:[display:revert] lg:hidden xl:hidden print:hidden"></div>',
        warnings: [],
      });
      expect(transformTemplate(result.html)).toEqual(result);
    }
  });

  it.each([
    '[fxHide.print]="hide" fxShow',
    'fxLayout.print="row"',
    'gdAuto.print="row"',
    'fxShow.print="maybe"',
    'fxShow.print=" false "',
    'fxHide.print="false "',
  ])('leaves unsupported print inputs for review: %s', attrs => {
    const html = `<div ${attrs}></div>`;
    const result = transformTemplate(html);
    expect(result.html).toBe(html);
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});
