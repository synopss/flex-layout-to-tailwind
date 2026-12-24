# Product scope

FLTT helps Angular maintainers replace literal Angular Flex-Layout directives and selected bound inputs in external templates with Tailwind utilities. A useful migration produces a diff the maintainer can review and a layout they can compare with the original.

## Choose a workflow

- **Learn a mapping.** Run `npm run playground` in the repository. Edit a sample, compare the generated markup and explore how the layout changes across breakpoints. The diagrams illustrate a subset of flex behavior.
- **Review a migration.** Run `fltt --input ./app --dry-run` to see files, warnings and a proposed install command. Add `--json` for automation.
- **Convert templates.** Select an HTML file or pass `--templates-only` for a directory. Nx workspaces default to template conversion only. The maintainer handles setup in those cases.
- **Configure a project.** A standard directory migration can also update dependencies, Tailwind configuration and global styles. Use a [recoverable copy](SECURITY.md) and review all changes.

The [migration rules](MIGRATION_RULES.md) cover flex containers, flex items, visibility, responsive variants and selected grid directives. Open-ended expressions such as `[fxFlex]="width"`, inline TypeScript templates and Angular module imports need manual review. Check remaining references before removing Flex-Layout.

## How to judge a change

1. Supported attributes should migrate in one pass, independent of attribute order. A second pass should produce no further edits.
2. Preserve existing classes, content and Angular expressions. Leave ambiguous input intact and explain what needs manual review.
3. Verify both the generated markup and its effects. Build the target application and compare rendered layouts around the breakpoints it uses.
