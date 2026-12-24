# Template migration rules

FLTT converts literal directives in external templates. It edits individual attributes in the original markup, keeping existing class tokens, comments, entities, Angular expressions and control flow intact. Quoted markup in interpolations, `@let` values and control-flow expressions such as `@else if` stays part of the expression. Class names inside an interpolation do not count as unconditional utilities. If an expression is unbalanced, FLTT warns and leaves the template unchanged. It skips `script`, `style`, `textarea`, `title` and `ngNonBindable` subtrees.

Check the report for remaining directives. FLTT leaves bindings such as `[fxLayout]` and open-ended `[fxFlex]`, interpolated values such as `fxFlex="{{ size }}"`, unknown breakpoints and unsupported CSS expressions for manual migration. Warnings name attributes without printing their values. If a changed opening tag contains duplicate attributes, FLTT leaves the template unchanged and reports the ambiguity.

Keep responsive aliases together when Angular still controls a property. For example, FLTT keeps both inputs in `<div [fxLayout]="mode" fxLayout.xs="column">`. Replacing just the phone override would let Angular's inline direction win. A separate input such as `fxFlexOrder` can still migrate unless a style or binding could override its utility. FLTT checks runtime class lists and responsive `ngClass` and `ngStyle` inputs too.

## Examples

The table gives representative class tokens. Existing classes, parent direction and related directives can affect the complete output.

| Input | Added classes |
| --- | --- |
| `fxLayout="column wrap"` | `flex flex-col flex-wrap` |
| `fxLayoutAlign="center center"` | `flex justify-center content-center items-center` |
| `fxLayoutAlign="start space-between"` | `flex justify-start content-between items-stretch` |
| `fxLayout="row" fxLayoutGap="16px"` | `flex flex-row gap-4` |
| `fxLayout="row wrap" fxLayoutGap="18px"` | `flex flex-row flex-wrap [&>*:not(:last-child)]:mr-[18px]` |
| `fxLayoutGap="20px grid"` | `-mr-5 -mb-5 [&>*]:pr-5 [&>*]:pb-5` on the container |
| `fxFlex` | `flex-1` |
| `fxFlex="50"` | `grow shrink basis-full max-w-[50%] box-border` |
| `fxFlex="100px"` | `grow shrink basis-[100px] min-w-[100px] max-w-[100px] box-border` |
| `fxFlex="1 1 50%"` | `grow shrink basis-full max-w-[50%] box-border` |
| `fxFlex fxGrow="1" fxShrink="1"` | `grow shrink basis-0` |
| `fxFlexAlign="end"` | `self-end` |
| `fxFlexOrder="-2"` | `-order-2` |
| `fxFlexOffset="8px"` | `ml-2` by default, `mt-2` under a `flex-col` parent |
| `fxFill` or `fxFlexFill` | `h-full w-full min-h-full min-w-full` |
| `fxHide` or `fxShow="false"` | `hidden` |
| `fxShow` or `fxHide="false"` | `[display:revert]` |

## Angular bindings

FLTT considers a sizing directive and its inputs as one group, including responsive owners. A simple property binding can stay dynamic without the original Angular directive.

```html
<div fxFlex="50" [fxGrow]="grow"></div>
<!-- After migration -->
<div class="grow-[var(--fltt-grow)] shrink basis-full max-w-[50%] box-border" [style.--fltt-grow]="grow || '1'"></div>
```

- Use base `fxGrow` and `fxShrink` inputs with a base or responsive `fxFlex`. Angular does not expose breakpoint-specific factors such as `fxGrow.md`. FLTT keeps the group for review if it encounters one.
- A grow or shrink factor can be a literal, a property path such as `item.grow`, or a single interpolated property. The converter recognizes bracket, `bind-` and Angular `data-` binding forms. It uses CSS custom properties for runtime factors. As in Flex-Layout, numeric zero supplied through a property binding falls back to one, while the string `'0'` disables the factor.
- A bound basis can be a literal or a simple choice like `[fxFlex]="compact ? 100 : 50"`. Conditional `[class]` expressions contain complete utility names so Tailwind can discover both outcomes. A three-part literal basis supplies its own factors.
- Standalone `[fxShow]` and `[fxHide]` predicates become Angular class bindings. FLTT preserves Flex-Layout's treatment of the string `'false'` and the empty string. A dynamic input mixed with competing visibility or display rules requires review.
- If a value can be any basis at runtime, needs a pipe or method for sizing, or conflicts with an existing class or sizing binding, FLTT keeps the affected group and warns. Unrelated attributes such as `fxFlexOrder` can still migrate.

The sizing examples assume a nonwrapping row. Percentage sizes normally cap the item's width. A wrapped row uses the exact percentage as its basis for line breaking. Fixed lengths can set both minimum and maximum sizes. Column layouts use height instead, and responsive changes clear obsolete bounds. When a parent has a bound or unsupported direction, FLTT keeps its layout and dependent sizing and offset inputs together for review. The reverse also applies. A child that still needs Angular sizing can set an inline direction on its parent, so FLTT keeps the parent layout and its dependent items together. Existing sizing styles and utilities that could override the generated classes also require review. This includes logical dimensions such as `max-inline-size` and `min-block-size`.

Flex-Layout normally adds flex display to a plain parent. FLTT adds `flex` to that parent when migrating the child, looking through `ng-container` wrappers. For example, `<section><i fxFlex></i></section>` becomes `<section class="flex"><i class="flex-1"></i></section>`. A responsive-only child can enable flex display that persists after a resize. For example, with `<section><i fxFlex.xs="50"></i></section>`, opening the page on a phone and resizing to desktop can give a different result from opening it on desktop. FLTT leaves this group for review unless the parent already supplies the required display. Conditional children may also require review. A parent with only `class="inline-flex"` can shrink after migration because an Angular child currently forces block-level flex display. FLTT preserves that group. An explicit `fxLayout="row inline"` can still migrate.

An explicit structural template such as `<ng-template [ngIf]="shown">` inserts its children into the surrounding layout. FLTT follows that relationship when determining the sizing axis or keeping an unresolved group together. An ordinary template reference can render elsewhere, so FLTT avoids inferring its layout. When an outlet such as `ngTemplateOutlet` or an `ngIf` alternative can insert a different template, FLTT keeps the surrounding layout for review. Check layouts controlled by external CSS, a component host outside the template, or a custom `addFlexToParent` setting.

FLTT resolves visibility and layout together. A hidden container stays hidden when its direction changes. Showing it restores its active flex or grid display. With visibility alone, `[display:revert]` restores the browser default, so a `span` remains inline. Check custom styles that override that default. A simple inline display declaration or display utility stays intact. For example, `<span fxHide.xs style="display:inline-block">` becomes `<span class="xs:!hidden" style="display:inline-block">`. Showing the span after a base hide uses `xs:!inline-block`. Dynamic display bindings, competing declarations and `!important` styles need manual review.

Existing display, direction and wrapping utilities can override a generated class. For example, FLTT keeps `<section fxLayout="row" class="hidden">` for review even when no child has a sizing directive. It also checks Angular bindings such as `[className]` and `[class.flex-col]` and reads inline styles with comments and encoded characters.

## Grid containers

The following literals work with or without a breakpoint suffix. FLTT converts `gdInline` with its grid owner. A literal `gdInline` uses Angular’s decoded value, including any surrounding spaces. Only the exact string `false` disables inline display. A bare `gdInline` gives `inline-grid`, while a property like `[gdInline]="inline"` switches between `inline-grid` and `grid` at runtime. Unsupported grid inputs or competing layouts leave the group for review.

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

The [generated screens](../stubs/config.js) define bounded ranges. For example, `xs` ends at 599px, `sm` spans 600–959px and `gt-sm` starts at 960px. FLTT keeps nonoverlapping aliases. When ranges overlap, the [breakpoint helpers](../src/util/breakpoint.ts) apply Angular priority within each screen. For example, `fxLayout.gt-xs="column" fxLayout.md="row"` produces columns on `sm`, `lg` and `xl` and a row on `md`. This prevents a broader CSS rule from overriding the exact screen. Overlapping groups with unsupported literals remain for manual review. If a target already has a Tailwind config, check its screen definitions because setup leaves the existing config in place.

The parent’s active direction determines a child's offset. With `fxLayout="row" fxLayout.xs="column"`, a child with `fxFlexOffset.xs="8px"` receives `xs:mt-2`. Switching from `fxLayout="row wrap"` to `fxLayout.xs="row"` adds `xs:flex-nowrap`.

An ordinary gap alone does not establish a flex container. FLTT keeps it for review if an active range has no known layout or alignment. In grid gap mode, parent selectors target actual rendered children, including children inside `ng-container`. Wrapped layouts use trailing margins even for fixed lengths so line spacing stays unchanged.

Nonwrapping rows use `gap-x-[10%]` for `fxLayoutGap="10%"`. The browser applies spacing between visible items in visual order, including when a child is hidden on phones. Columns and wrapping layouts use trailing margins to preserve width-relative percentages and line breaks. FLTT clears stale spacing when the layout changes. It warns when margins cannot safely account for visibility, order, reverse offsets or a change between ordinary and grid spacing.

Angular visibility directives notify a retained gap when children appear or disappear. If the parent still needs `fxLayoutGap`, FLTT also keeps its children’s visibility and order directives. The following group stays intact because the bound size requires Angular.

```html
<section fxLayout="row" fxLayoutGap="8px">
  <i [fxFlex]="size">A</i><b [fxHide]="hidden">B</b>
</section>
```

Check existing spacing rules before migrating. Angular can override margins on children or, in grid mode, padding on children and margins on the container. FLTT checks those styles and utilities before removing the directive. It also checks for competing margins before converting an offset or a fill directive. For example, a row with `class="gap-8"` and `fxLayoutGap="8px"` can have a 32px native gap plus an 8px margin. FLTT preserves those inputs because two Tailwind gap utilities would compete.

Angular adds margins to element children. A native CSS gap can also space text and individual items inside a `display: contents` wrapper. FLTT leaves ambiguous spacing for review, including when an absolutely positioned or fixed item leaves the flex flow or a child's grid gap can overwrite the parent's margins.

Check the rendered layout on both sides of breakpoint boundaries, especially when overriding direction, spacing or visibility. A second migration should leave the template byte-for-byte unchanged.

## Tailwind prefixes

Standard project setup reads a static `prefix` from the exported Tailwind 3 config object or a Tailwind 4 `prefix(...)` declaration on a theme or theme-bearing import. Existing class names are left alone. With `tw-` in v3, `xs:flex-col` becomes `xs:tw-flex-col`. With `prefix(tw)` in v4, it becomes `tw:xs:flex-col`. This also applies to the utility names in generated Angular bindings.

The manifest must select one supported Tailwind major. In either version a stylesheet’s `@config` must point to the selected root config. FLTT checks nested declarations too, because Tailwind 3 can select a config inside a layer. Place the Tailwind 3 `@tailwind utilities` directive at the top level so every template can use its selectors. Put the prefix directly in the exported object. An unresolved assignment like `module.exports[key] = value` can overwrite it and stops setup. Multiple exports, prefix deletions and mutations such as `Object.assign(module.exports, options)` also require manual review.

In Tailwind 4, load the active theme before a theme reference. Import the theme and utilities globally, either at the top level or inside a layer. Imports restricted to a selector, media query or feature condition cannot supply styles everywhere. Load the global utilities first because a later import can be ignored. FLTT checks prefixes in nested theme declarations and `theme(prefix(tw))` imports too. A reference-only import supplies no utilities, and a theme reference loaded first can leave spacing variables undefined. For example, place `@import "tailwindcss";` before `@reference "tailwindcss";`. Generated content paths cover `.htm` and `.html` in any letter case along with `.ts`.

The CLI does not execute config code or follow imports to infer a prefix. Resolve ambiguous declarations and incompatible Tailwind versions before applying changes. A template-only migration skips project inspection and uses unprefixed utilities.
