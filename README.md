# FLTT (Flex-Layout to Tailwind)

FLTT converts Angular Flex-Layout directives in HTML templates into Tailwind CSS utilities. For example, `<div fxLayout="row" fxLayout.xs="column">` becomes `<div class="flex flex-row xs:flex xs:flex-col">`. The generated Tailwind configuration defines `xs` as a screen up to 599.98 px wide.

**Start with a dry run on a recoverable copy.** Review warnings, Angular imports and the resulting layout before removing Flex-Layout. If an install fails, FLTT preserves files edited since the migration wrote them and reports any incomplete rollback. See the [migration rules](docs/MIGRATION_RULES.md) and [file and installation precautions](docs/SECURITY.md).

## Try the current checkout

Use Node.js 22.12+ on the 22 line or Node.js 24 and npm. From this repository, build and preview changes to a separate project.

```sh
npm ci
npm run build
node dist/main.js --input ../my-app --dry-run --json
```

## Usage

The npm package installs the `fltt` command with `npm install -g flex-layout-to-tailwind`. Released versions may differ from this checkout. Substitute `node dist/main.js` for `fltt` when using the local build.

```sh
fltt --input ../my-app --dry-run
fltt --input ../my-app --skip-install
fltt --input ../my-app/src/card.html
fltt --input ../templates --templates-only
```

Each example is a separate operation. A single `.html` or `.htm` file, an Nx workspace or `--templates-only` converts templates without changing dependencies or configuration. Directory traversal respects the root `.gitignore` and skips links and common generated directories.

For a standard project with `package.json` and `src/`, FLTT also plans dependency, Tailwind configuration and global stylesheet changes. It preserves existing configuration files and warns about setup that needs review. When the manifest changes, it runs the package manager selected by `packageManager` or a lockfile, defaulting to npm. Use `--skip-install` to review and install manually. A failed install triggers a best-effort rollback of FLTT edits. Package scripts and lockfile changes can remain.

| Option | Behavior |
| --- | --- |
| `-I, --input <path>` | Select a project or template. An interactive terminal can prompt for this path. |
| `--dry-run` | List planned changes without writing files or installing packages. |
| `--json` | Print a [machine-readable report](docs/DESIGN.md#cli) with paths and warnings. |
| `--templates-only` | Skip project setup. |
| `--tailwind 3` or `--tailwind 4` | Select a new setup. Defaults to 4 for Angular 19+ and 3 otherwise. Conflicts with an existing different major fail before writing. |
| `--config-extension js\|cjs\|ts` | Choose a new config format. Defaults to JS for v3 and CommonJS for v4. |
| `--skip-install` | Apply edits and defer installation. |
| `-F, --forceInstallDependencies` | Force installation even for an unchanged manifest. Incompatible with `--skip-install`. |
| `-D, --debug` | Include skipped paths in the text report. |

Angular bindings and unsupported directives may still need Flex-Layout. FLTT leaves unresolved attributes for review and keeps the dependency when it detects remaining references. Inspect inline TypeScript templates manually.

Standard project migrations detect a literal Tailwind 3 config prefix or a Tailwind 4 CSS prefix without executing the config. For example, `prefix: 'tw-'` gives `xs:tw-flex-col`, while `@import "tailwindcss" prefix(tw);` gives `tw:xs:flex-col`. FLTT stops before writing if a prefix is ambiguous, a Tailwind version range spans multiple majors, or a stylesheet selects a different config. Tailwind 4 needs globally available theme and utility imports. Load the active theme before any theme reference so spacing utilities can resolve their CSS variables. Single files, Nx workspaces and `--templates-only` use unprefixed utilities. Review imported config and custom breakpoints manually. For Sass or Less, configure a separate global CSS file as directed by the warning.

For tests, browser checks, benchmarks and automation, see [Contributing](CONTRIBUTING.md#local-verification).

## Status

Flex-Layout has two APIs: a static and a responsive one. The first one is used to handle fixed values, the second one adds breakpoints to handle responsiveness.

Flex sizing follows the parent’s direction and wrapping. FLTT restores implicit flex display on a plain parent when a child requires it unconditionally. It keeps dependent directives for review when the result depends on resize history, runtime direction or competing styles. Ordinary gaps need a known layout. If Angular still controls the gap, FLTT also keeps the visibility and order directives that update it. Visibility follows the active layout, and overlapping aliases resolve by Flex-Layout priority. FLTT keeps responsive overrides with any bound or unsupported input that could override their CSS. FLTT migrates supported [bound inputs together](docs/MIGRATION_RULES.md#angular-bindings). For example, `fxFlex="50" [fxGrow]="grow"` keeps the grow factor dynamic through an Angular style binding. If an input still needs its directive, FLTT keeps the group and warns. The following tables show the directive families covered by the CLI. See the [migration rules](docs/MIGRATION_RULES.md) for examples and breakpoint ranges.

### API for DOM containers

| Flex-Layout Attribute | Static API         | Responsive API     |
|-----------------------|--------------------|--------------------|
| fxLayout              | :white_check_mark: | :white_check_mark: |
| fxLayoutAlign         | :white_check_mark: | :white_check_mark: |
| fxLayoutGap           | :white_check_mark: | :white_check_mark: |
| gdAlignColumns        | Literal alignment  | Literal alignment  |
| gdAlignRows           | Literal alignment  | Literal alignment  |
| gdAreas               | Rectangular areas  | Rectangular areas  |
| gdAuto                | Literal flow       | Literal flow       |
| gdColumns             | Literal tracks     | Literal tracks     |
| gdGap                 | One or two lengths | One or two lengths |
| gdInline              | With grid owner    | Via grid owner     |
| gdRows                | Literal tracks     | Literal tracks     |

See the [grid examples](docs/MIGRATION_RULES.md#grid-containers) for alignment, auto-placement, named areas and track syntax. FLTT leaves dynamic values, competing styles and grid containers with visibility directives for manual review. When several grid directives set display on one element, they must cover the same ranges.

### API for DOM elements

| Flex-Layout Attribute    | Static API         | Responsive API     |
|--------------------------|--------------------|--------------------|
| fxFlex                   | :white_check_mark: | :white_check_mark: |
| fxGrow, fxShrink         | With fxFlex        | No API             |
| fxFlexOrder              | :white_check_mark: | :white_check_mark: |
| fxFlexOffset             | :white_check_mark: | :white_check_mark: |
| fxFlexAlign              | :white_check_mark: | :white_check_mark: |
| fxFlexFill, fxFill       | :white_check_mark: | No API             |
| gdArea                   | Name or grid lines | Name or grid lines |
| gdColumn                 | Lines and spans    | Lines and spans    |
| gdRow                    | Lines and spans    | Lines and spans    |
| gdGridAlign              | Literal alignment  | Literal alignment  |

See [grid items](docs/MIGRATION_RULES.md#grid-items) for examples and combinations that need review.

### API for any element

| Flex-Layout Attribute | Static API         | Responsive API     |
|-----------------------|--------------------|--------------------|
| fxHide                | :white_check_mark: | Screens and print  |
| fxShow                | :white_check_mark: | Screens and print  |
| ngClass               | Angular, preserved | Manual review      |
| ngStyle               | Angular, preserved | Manual review      |
| src on img (ImgSrc)   | HTML, preserved    | Manual review      |

Generated breakpoints apply only to screens. If you have an existing Tailwind configuration, check that its width queries include `screen and` so they stay inactive when printing.

FLTT preserves ordinary Angular class and style bindings and image sources. Flex-Layout adds forms such as `[ngClass.xs]`, `[ngStyle.md]` and `<img src.xs="small.jpg">`. FLTT [reports these for review](docs/MIGRATION_RULES.md#responsive-angular-inputs-and-images) and keeps the dependency in standard projects.

## Contributing

See the [contributor guide](CONTRIBUTING.md) to run the CLI, verify a migration and compile the Angular fixture. The [architecture guide](docs/ARCHITECTURE.md) shows how a project moves through the CLI.

## Code of Conduct

Please read and follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## License

This project is licensed under the MIT License.
