# Template migration rules

FLTT converts literal directives in external templates. It edits individual attributes in the original markup, keeping existing class tokens, comments, entities, Angular expressions and control flow intact. It skips `script`, `style`, `textarea`, `title` and `ngNonBindable` subtrees.

Check the report for remaining directives. FLTT leaves bindings such as `[fxLayout]` and `bind-fxHide`, interpolated values such as `fxFlex="{{ size }}"`, unknown breakpoints and unsupported CSS expressions for manual migration. Warnings name attributes without printing their values. If a changed opening tag contains duplicate attributes, FLTT leaves the template unchanged and reports the ambiguity.

## Examples

The table gives representative class tokens. Existing classes, parent direction and related directives can affect the complete output.

| Input | Added classes |
| --- | --- |
| `fxLayout="column wrap"` | `flex flex-col flex-wrap` |
| `fxLayoutAlign="center center"` without a flex parent | `flex justify-center content-center items-center` |
| `fxLayoutAlign="start space-between"` without a flex parent | `flex justify-start content-between items-stretch` |
| `fxLayoutGap="16px"` | `flex gap-4` |
| `fxLayoutGap="18px"` | `flex gap-[18px]` |
| `fxLayoutGap="20px grid"` | `flex -mr-5 -mb-5` on the container, `pr-5 pb-5` on direct children |
| `fxFlex` | `flex-1` |
| `fxFlex="50"` | `basis-1/2` |
| `fxFlex="100px"` | `basis-[100px]` |
| `fxFlex="1 1 50%"` | `grow shrink basis-1/2` |
| `fxFlex fxGrow="1" fxShrink="1"` | `grow shrink basis-0` |
| `fxFlexAlign="end"` | `self-end` |
| `fxFlexOrder="-2"` | `-order-2` |
| `fxFlexOffset="8px"` | `ml-2` by default, `mt-2` under a `flex-col` parent |
| `fxFill` or `fxFlexFill` | `h-full w-full min-h-full min-w-full` |
| `fxHide` or `fxShow="false"` | `hidden` |
| `fxShow` or `fxHide="false"` | `block` |

Use `fxGrow` and `fxShrink` alongside `fxFlex`. A three-part `fxFlex` value supplies its own grow and shrink factors. Review combinations of display utilities such as `block` and `flex` on the same element.

## Grid containers

The following literals work with or without a breakpoint suffix.

| Input | Added classes |
| --- | --- |
| `gdColumns="1fr 2fr"` | `grid grid-cols-[1fr_2fr]` |
| `gdRows="auto 1fr"` | `grid grid-rows-[auto_1fr]` |
| `gdColumns.sm="repeat(2, minmax(0, 1fr))"` | `sm:grid sm:grid-cols-[repeat(2,minmax(0,1fr))]` |
| `gdGap="16px"` | `grid gap-4` |
| `gdGap="8px 1rem"` | `grid gap-y-2 gap-x-[1rem]` |

Use space-separated tracks with `auto`, `min-content`, `max-content`, zero, or nonnegative values in `fr`, `px`, `em`, `rem`, `%`, `vw` or `vh`. A track may use `minmax()` with two simple bounds or `repeat()` with one track. For gaps, supply a single value or a row gap followed by a column gap. CSS variables, complex track lists, named areas, item placement and grid alignment require manual review.

## Responsive layouts

FLTT emits base classes first, then prefixes each responsive utility with its breakpoint. A responsive gap uses the matching layout direction when present, otherwise the base layout. The following example gives the same result in either attribute order.

```html
<div class="card" fxLayout="row" fxLayout.xs="column"></div>
<!-- Expected after one pass -->
<div class="card flex flex-row xs:flex xs:flex-col"></div>
```

The [generated screens](../stubs/config.js) define bounded ranges. For example, `xs` ends at 599px, `sm` spans 600–959px and `gt-sm` starts at 960px. The [breakpoint helpers](../src/util/breakpoint.ts) retain these aliases. If a target already has a Tailwind config, check its screen definitions because setup leaves the existing config in place.

Check the rendered layout on both sides of breakpoint boundaries, especially when overriding direction, spacing or visibility. A second migration should leave the template byte-for-byte unchanged.
