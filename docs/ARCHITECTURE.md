# Architecture

The CLI calls [`transformTemplate`](../src/converter/transform.ts). It takes template text and an optional Tailwind prefix and returns converted HTML plus warnings.

```mermaid
flowchart TD
    A[CLI target] --> B[Discover templates]
    B --> P[Inspect project prefix when setup is enabled]
    P --> C[Transform template]
    C --> F[Collect CLI changes and warnings]
    F --> G{Standard project setup?}
    G -->|Yes| H[Plan packages, config and styles]
    G -->|No| I{Dry run?}
    H --> I
    I -->|Yes| J[Report plan]
    I -->|No| K[Apply changes and optional install]
    K --> L[Report result]
```

## From input to output

1. **Find the templates.** The [entry point](../src/main.ts) builds to `dist/main.js`. The [CLI](../src/cli/cli.ts) resolves the target and formats the result. The [migrator](../src/migrator/migrator.ts) accepts a single file or discovers templates with the [folder walker](../src/migrator/folder-migrator.ts).
2. **Inspect the project.** [Tailwind setup](../src/cli/setup-tailwind.ts) checks the [config prefix](../src/cli/config-prefix.ts) and [stylesheet](../src/cli/stylesheet.ts) before conversion. Single files, Nx workspaces and `--templates-only` skip project setup.
3. **Convert each template.** The [transformer](../src/converter/transform.ts) masks Angular expressions for parsing. It applies the edits described below to the original source so unrelated markup and formatting survive.
4. **Plan project changes.** [Package planning](../src/cli/dependencies-update.ts) selects a Tailwind major and checks for remaining Flex-Layout references before removing the dependency. Setup plans changes to config files and styles using the [stubs](../stubs/).
5. **Apply the plan.** A dry run ends with a report. Otherwise, the [file writer](../src/migrator/file-migrator.ts) applies changes, runs any requested install and attempts rollback on failure. See the [security notes](SECURITY.md) for rollback limits.

## How directives interact

The [converter](../src/converter/converter.ts) visits parents before children so each child can use the layout of its parent.

- [Bound inputs](../src/converter/bindings.ts) migrate together only when every possible literal alternative converts successfully.
- [Layout checks](../src/converter/layout-conflicts.ts) detect classes, styles and bindings that compete with flex or grid display, direction and alignment. The [visibility converter](../src/converter/extended/show-hide.ts) uses these checks when restoring an element's display.
- [Responsive groups](../src/converter/responsive.ts) keep aliases together when a [style conflict](../src/converter/style-conflicts.ts) could override the new utility. [Spacing checks](../src/converter/flex/layout-gap/spacing-conflicts.ts) also account for child margins, visibility and order.
- [Parent reconciliation](../src/converter/parent-layout.ts) checks dependencies from children to parents, then restores retained layout and gap dependencies from parents to children.

## Changing a directive

Add a focused converter test and exercise the built CLI on a disposable template containing only the affected directive. Include base and responsive attributes in both orders. Check that the second pass leaves the result unchanged. Update the [mapping examples](MIGRATION_RULES.md) when behavior changes.

The [Vitest projects](../vitest.config.mts) cover unit tests and compiled CLI subprocesses. The [Angular fixture](../tests/angular/verify.test.ts) isolates compiler dependencies. [Browser comparisons](../tests/visual/layout.test.ts) render an Angular Flex-Layout reference and the migrated Tailwind template at selected viewport widths.
