# Architecture

The CLI and browser playground share [`transformTemplate`](../src/converter/transform.ts). It takes template text and an optional Tailwind prefix and returns converted HTML plus warnings. Only the CLI plans filesystem and package changes.

```mermaid
flowchart TD
    A[CLI target] --> B[Discover templates]
    B --> P[Inspect project prefix when setup is enabled]
    P --> C[Transform template]
    D[Playground editor] --> C
    C --> E[Show output and layout diagrams in browser]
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

1. The `fltt` executable runs `dist/main.js`, compiled from [src/main.ts](../src/main.ts). The [CLI handler](../src/cli/cli.ts) resolves user input and formats the result. The [migrator](../src/migrator/migrator.ts) handles a single file or uses the [folder walker](../src/migrator/folder-migrator.ts) to discover templates.
2. The [transformer](../src/converter/transform.ts) masks expressions for parsing and records original attributes. The [converter](../src/converter/converter.ts) groups directives by breakpoint and applies each rule. The [style checks](../src/converter/style-conflicts.ts) keep aliases together when an existing property or binding could override a utility. The [binding converter](../src/converter/bindings.ts) tests the complete set of literal alternatives before replacing a group of inputs. The [parent layout pass](../src/converter/parent-layout.ts) checks sizing dependencies from children to parents, then restores any retained layout and gap dependencies from parents to children. The transformer replays attribute edits against the source to preserve unrelated markup and formatting.
3. For project setup, [package planning](../src/cli/dependencies-update.ts) selects a Tailwind major and [setup](../src/cli/setup-tailwind.ts) plans config and stylesheet edits using [stubs](../stubs/). Single files, Nx workspaces and `--templates-only` bypass setup.
4. Outside a dry run, the [file writer](../src/migrator/file-migrator.ts) applies planned changes, runs any requested install and attempts rollback on failure. See the [security notes](SECURITY.md) for rollback limits.

The [playground](../playground/main.ts) calls the same transformer in memory. Vite provides the screen ranges from [the config stub](../stubs/config.js). The [diagram renderer](../playground/preview.ts) interprets a limited set of layout properties independently on each side.

## Changing a directive

Add a focused converter test and exercise the built CLI on a disposable template containing only the affected directive. Include base and responsive attributes in both orders. Check that the second pass leaves the result unchanged. Update the [mapping examples](MIGRATION_RULES.md) when behavior changes.

The [Vitest projects](../vitest.config.mts) cover unit tests and compiled CLI subprocesses. The [Angular fixture](../tests/angular/verify.test.ts) isolates compiler dependencies. [Browser comparisons](../tests/visual/layout.test.ts) render an Angular Flex-Layout reference and the migrated Tailwind template at selected viewport widths.
