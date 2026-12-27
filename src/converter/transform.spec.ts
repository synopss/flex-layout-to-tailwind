import { transformTemplate } from './transform';

describe('template source preservation', () => {
  it.each([
    '@let message = "<i fxHide>example</i>";',
    String.raw`@let message = 'it\'s; <i fxHide>example</i>';`,
    String.raw`@let message = "a\\" + "\"; <i fxHide>example</i>";`,
    '@let $message2 = `a; <i fxHide>example</i>`;',
    '@let message =\n  left<right ? "<i fxHide>example</i>" : "<b [fxFlex]>other</b>";',
    '@let first = "{{ <i fxHide>"; @let message = "</i>";',
  ])('preserves @let values and still migrates adjacent elements in %s', declaration => {
    const input = `<b fxHide></b>${declaration}<p fxFlex>{{ message }}</p>`;
    const expected = `<b class="hidden"></b>${declaration}<p class="flex-1">{{ message }}</p>`;
    expect(transformTemplate(input)).toEqual({ html: expected, warnings: [] });
    expect(transformTemplate(expected)).toEqual({ html: expected, warnings: [] });
  });

  it.each([
    '@if (label) {{{ label }} <p fxShow>Hi</p>} @else {{{ other }}}',
    '@for (item of items; track item) {{{ item }}} @empty {{{ label }} <p fxShow>Hi</p>}',
    '@if (label === "new") {Hi} @else if (label === "<i fxHide>x</i>") {<p fxShow>Hi</p>}',
    '@if ({state: {message: "<i fxHide>x</i>"}}; as item) {<p fxShow>{{ item.state.message }}</p>}',
    '@if (matches(") { <b fxHide>", [{key: ";"}])) {<p fxShow>Hi</p>}',
    '@let state = {keys: [";<i fxHide>x</i>"]}; <p fxShow>{{ state.keys[0] }}</p>',
    '<!-- @let msg = "note" --> <p fxShow>&nbsp;</p>',
    "<div>{{ label // it's a test }}</div> <p fxShow>Hi</p> <div>{{ label // it's foo }}</div>",
    '<!-- {{ --> <p fxShow>{{ label }}</p>',
    '<div title="{{"></div><p fxShow>{{ label }}</p>',
    '<script>const text = "{{";</script><p fxShow>{{ label }}</p>',
  ])('only migrates the live paragraph in %s', html => {
    const expected = html.replace('<p fxShow>', '<p class="[display:revert]">');
    expect(transformTemplate(html)).toEqual({ html: expected, warnings: [] });
    expect(transformTemplate(expected)).toEqual({ html: expected, warnings: [] });
  });

  it('warns when disabled interpolation text would cross into live elements', () => {
    const html = '<div ngNonBindable>{{</div> <p fxShow>Hi</p><!-- }} -->';
    expect(transformTemplate(html)).toEqual({ html, warnings: [expect.stringContaining('Unbalanced')] });
  });

  it('reports an ambiguous expression without rewriting quoted markup', () => {
    const html = '@if (match("<i fxHide>")) {<p fxShow></p>} @let x = [1;';
    expect(transformTemplate(html)).toEqual({ html, warnings: [expect.stringContaining('Unbalanced')] });
  });

  it('only edits relevant attributes, preserving Angular syntax, whitespace and entities', () => {
    const input = `@if (left<right) {\r\n  <my-Card
    #ref
    class = 'card  {{ busy ? "muted" : "" }}'
    [title]="a > b ? 'hi' : 'no'"
    (click)="go($event)"
    fxLayout="row" fxLayout.xs="column" />\r\n}
@for (item of items; track item.id) {
  <p fxFlex>{{ item.a<b ? 'yes' : 'no' }}&nbsp;&amp;</p>
}`;
    const expected = input
      .replace("}}'", "}} flex flex-row xs:flex xs:flex-col'")
      .replace('\n    fxLayout="row" fxLayout.xs="column"', '')
      .replace('<p fxFlex>', '<p class="flex-1">');
    expect(transformTemplate(input)).toEqual({ html: expected, warnings: [] });
    expect(transformTemplate(expected)).toEqual({ html: expected, warnings: [] });
  });

  it('preserves comments, raw text, disabled bindings and directives inside interpolated strings', () => {
    const prefix = `<!-- <p fxShow> --><script>const text = '<div fxHide></div>';</script>
<style>.card::after { content: '<div fxFlex></div>' }</style>
<textarea><div fxLayout></div></textarea>
<div ngNonBindable><i fxHide></i></div>
{{ '<p fxShow>Title</p>' }}`;
    expect(transformTemplate(prefix + '<img fxFlex="50">')).toEqual({
      html: prefix + '<img class="grow shrink basis-full max-w-[50%] box-border">',
      warnings: [],
    });
  });

  it('leaves unhandled directives in place and names them without exposing values', () => {
    const raw = `[fxFlex]="secret" fxLayout="{{secret}}" bind-fxHide="secret" [gdArea]="secret" fxShow.md="secret" fxLayout.xyz="secret"`;
    const result = transformTemplate(`<div ${raw} fxFlexOrder="2"></div>`);
    expect(result.html).toBe(`<div ${raw} class="order-2"></div>`);
    expect(result.warnings).toHaveLength(6);
    expect(result.warnings.join(' ')).not.toContain('secret');
    for (const attr of ['[fxFlex]', 'fxLayout', 'bind-fxHide', '[gdArea]', 'fxShow.md', 'fxLayout.xyz']) {
      expect(result.warnings.join(' ')).toContain(attr);
    }
    expect(transformTemplate(result.html)).toEqual(result);
  });

  it.each([
    'src.xs="secret"',
    '[src.md]="secret"',
    'bind-src.lt-lg="secret"',
    'data-bind-src.gt-sm="secret"',
    'data-src.sm="{{secret}}"',
    'ngClass.sm="secret"',
    '[ngStyle.gt-md]="secret"',
  ])('reports only the responsive input in %s', input => {
    const warning = `Manual migration required for ${input.split('=')[0]}`;
    for (const attrs of [`src="default.jpg" ${input}`, `${input} src="default.jpg"`]) {
      const html = `<img ${attrs}>`;
      expect(transformTemplate(html)).toEqual({ html, warnings: [warning] });
    }
  });

  it('ignores ordinary Angular and HTML inputs and limits responsive src to images', () => {
    const html = `<img [src]="photo" [ngClass]="classes" [ngStyle]="styles" data-src.xs="lazy.jpg">
<img src="photo.jpg" srcset="photo.jpg 1x, large.jpg 2x">
<video src.xs="movie.mp4"></video><custom-element [src.md]="value"></custom-element>`;
    expect(transformTemplate(html)).toEqual({ html, warnings: [] });
  });

  it('keeps quoted grid area tokens intact in a single-quoted class', () => {
    const input = `<section class = 'card [content:"hello"]' gdAreas="main main | side ."></section>`;
    const html = `<section class = 'card [content:"hello"] grid [grid-template-areas:"main_main"_"side_."]'></section>`;
    expect(transformTemplate(input)).toEqual({ html, warnings: [] });
    expect(transformTemplate(html)).toEqual({ html, warnings: [] });
  });

  it.each([
    'fxFlex="calc(100% - 1rem)"',
    'fxFlex="abc"',
    'fxFlexOrder="1foo"',
    'fxFlexOffset="-3px"',
    'fxLayoutGap="7qu"',
    'fxLayout="row magic"',
    'fxLayoutAlign="bogus"',
    'fxFlexAlign="bad"',
    'fxFill="{{ condition }}"',
    'fxFlex="50" fxGrow="{{ getFactor() }}"',
    'gdRows="1fr; color:red"',
    'gdColumns="var(--private)"',
    'gdGap="bogus"',
  ])('does not silently replace invalid %s', attributes => {
    const input = `<div ${attributes}></div>`;
    const result = transformTemplate(input);
    expect(result.html).toBe(input);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('preserves child class tokens when targeting them with grid-gap padding', () => {
    const input = '<article fxLayoutGap="8px grid"><img><p class=card><input></p><span class="pr-2"></span></article>';
    expect(transformTemplate(input).html).toBe(
      '<article class="-mr-2 -mb-2 [&>*]:pr-2 [&>*]:pb-2"><img><p class=card><input></p><span class="pr-2"></span></article>',
    );
  });

  it('leaves duplicate attributes unchanged with a warning', () => {
    const input = '<input fxLayout="column" fxLayout="row">';
    const result = transformTemplate(input);
    expect(result.html).toBe(input);
    expect(result.warnings).toHaveLength(1);
  });

  it('emits grid utilities for explicit tracks and one or two gap values', () => {
    const input =
      '<div gdRows="auto 1fr" gdGap="8px 1rem" gdColumns.sm="1fr" gdColumns="repeat(2, minmax(0, 1fr))" gdGap.sm="4px"></div>';
    const html =
      '<div class="grid grid-cols-[repeat(2,minmax(0,1fr))] grid-rows-[auto_1fr] gap-y-2 gap-x-[1rem] sm:grid sm:grid-cols-[1fr] sm:gap-1"></div>';
    expect(transformTemplate(input)).toEqual({ html, warnings: [] });
    expect(transformTemplate(html)).toEqual({ html, warnings: [] });
  });

  it('keeps decimal values and distinguishes pixels from percentages', () => {
    expect(
      transformTemplate('<p fxLayout="row" fxFlex="100px" fxFlex.xs="33.75%" fxLayoutGap="4.25px"></p>').html,
    ).toBe(
      '<p class="flex flex-row gap-[4.25px] grow shrink basis-[100px] min-w-[100px] max-w-[100px] box-border xs:grow xs:shrink xs:basis-full xs:min-w-[auto] xs:max-w-[33.75%]"></p>',
    );
  });
});
