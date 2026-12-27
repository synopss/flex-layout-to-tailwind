# FLTT (Flex-Layout to Tailwind)

This CLI helps you migrate Angular templates from the deprecated Flex-Layout library to Tailwind CSS utility classes.

**:warning: FLTT edits files in place and may install dependencies. Back up your project and start with a dry run.**

## Installation

Use Node.js 22.12 or later on the 22.x line, or Node.js 24. Install FLTT globally with npm.

```bash
npm i -g flex-layout-to-tailwind
```

## Usage

Run `fltt` in a terminal to choose a project directory or an HTML file.

```bash
fltt
```

You can also provide the path directly. Preview the changes first with `--dry-run`.

```bash
fltt --input ./path/to/your/project --dry-run
```

To apply the changes, run the same command without `--dry-run`.

```bash
fltt --input ./path/to/your/project
```

To migrate only the HTML templates and leave dependencies and configuration untouched, use `--templates-only`.

```bash
fltt --input ./path/to/your/project --templates-only
```

Use `--debug` to see skipped paths or `--forceInstallDependencies` to force a dependency install. Run `fltt --help` for all options.

## Status

The static API sets a fixed value, such as `fxLayout="row"`. The responsive API applies a value at a breakpoint, such as `fxLayout.xs="column"`.

The tables below show which attributes FLTT can migrate. Review warnings and check your layouts before removing Flex-Layout.

### API for DOM containers

| Flex-Layout Attribute | Static API         | Responsive API     |
|-----------------------|--------------------|--------------------|
| fxLayout              | :white_check_mark: | :white_check_mark: |
| fxLayoutAlign         | :white_check_mark: | :white_check_mark: |
| fxLayoutGap           | :white_check_mark: | :white_check_mark: |
| gdAlignColumns        | :white_check_mark: | :white_check_mark: |
| gdAlignRows           | :white_check_mark: | :white_check_mark: |
| gdAreas               | :white_check_mark: | :white_check_mark: |
| gdAuto                | :white_check_mark: | :white_check_mark: |
| gdColumns             | :white_check_mark: | :white_check_mark: |
| gdGap                 | :white_check_mark: | :white_check_mark: |
| gdInline              | :white_check_mark: | :x:                |
| gdRows                | :white_check_mark: | :white_check_mark: |

Grid directives support literal values. `gdAreas` requires rectangular areas, and `gdGap` accepts one or two lengths. Use `gdInline` with a grid directive such as `gdColumns`. Apply breakpoints to that directive, for example `gdColumns.xs`.

### API for DOM elements

| Flex-Layout Attribute    | Static API         | Responsive API     |
|--------------------------|--------------------|--------------------|
| fxFlex                   | :white_check_mark: | :white_check_mark: |
| fxGrow, fxShrink         | :white_check_mark: | No API             |
| fxFlexOrder              | :white_check_mark: | :white_check_mark: |
| fxFlexOffset             | :white_check_mark: | :white_check_mark: |
| fxFlexAlign              | :white_check_mark: | :white_check_mark: |
| fxFlexFill, fxFill       | :white_check_mark: | No API             |
| gdArea                   | :white_check_mark: | :white_check_mark: |
| gdColumn                 | :white_check_mark: | :white_check_mark: |
| gdRow                    | :white_check_mark: | :white_check_mark: |
| gdGridAlign              | :white_check_mark: | :white_check_mark: |

`fxGrow` and `fxShrink` require `fxFlex`. Grid items support named areas, grid lines, spans and literal alignment values.

### API for any element

| Flex-Layout Attribute | Static API         | Responsive API     |
|-----------------------|--------------------|--------------------|
| fxHide                | :white_check_mark: | :white_check_mark: |
| fxShow                | :white_check_mark: | :white_check_mark: |
| ngClass               | :x:                | :x:                |
| ngStyle               | :x:                | :x:                |
| src on img (ImgSrc)   | :x:                | :x:                |

`fxHide` and `fxShow` support screen and print breakpoints. FLTT preserves ordinary Angular bindings and image sources, and flags responsive variants for manual review.

## Contributing

To report a bug or contribute code, please read the [contributing guidelines](CONTRIBUTING.md).

## Code of Conduct

Please read and follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## License

This project is licensed under the MIT License.
