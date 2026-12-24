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
      html: prefix + '<img class="basis-1/2">',
      warnings: [],
    });
  });

  it('leaves unhandled directives in place and names them without exposing values', () => {
    const raw = `[fxFlex]="secret" fxLayout="{{secret}}" bind-fxHide="secret" gdArea="secret" fxShow.md="secret" fxLayout.xyz="secret"`;
    const result = transformTemplate(`<div ${raw} fxFlexOrder="2"></div>`);
    expect(result.html).toBe(`<div ${raw} class="order-2"></div>`);
    expect(result.warnings).toHaveLength(6);
    expect(result.warnings.join(' ')).not.toContain('secret');
    for (const attr of ['[fxFlex]', 'fxLayout', 'bind-fxHide', 'gdArea', 'fxShow.md', 'fxLayout.xyz']) {
      expect(result.warnings.join(' ')).toContain(attr);
    }
    expect(transformTemplate(result.html)).toEqual(result);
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
    'fxFlex="50" fxGrow="{{ expression }}"',
    'gdRows="1fr; color:red"',
    'gdColumns="var(--private)"',
    'gdGap="bogus"',
  ])('does not silently replace invalid %s', attributes => {
    const input = `<div ${attributes}></div>`;
    const result = transformTemplate(input);
    expect(result.html).toBe(input);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('retains existing class tokens and adds grid-gap padding to children only', () => {
    const input = '<article fxLayoutGap="8px grid"><img><p class=card><input></p><span class="pr-2"></span></article>';
    expect(transformTemplate(input).html).toBe(
      '<article class="flex -mr-2 -mb-2"><img class="pr-2 pb-2"><p class="card pr-2 pb-2"><input></p><span class="pr-2 pb-2"></span></article>',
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
    expect(transformTemplate('<p fxFlex="100px" fxFlex.xs="33.75%" fxLayoutGap="4.25px"></p>').html).toBe(
      '<p class="flex gap-[4.25px] basis-[100px] xs:basis-[33.75%]"></p>',
    );
  });
});
