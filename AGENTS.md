# Working on FLTT

FLTT migrates Angular Flex-Layout directives in HTML templates to Tailwind utilities. Read the [product scope](docs/PRODUCT.md) and [migration rules](docs/MIGRATION_RULES.md) before changing conversion behavior. [Architecture](docs/ARCHITECTURE.md) maps the CLI, file walker and converters. Consult [CLI design](docs/DESIGN.md) and [security](docs/SECURITY.md) for changes to prompts, installation or file access.

## Ownership

- Keep work local and unstaged. The maintainer handles commits, signing, pushes, tags, releases and GitHub actions such as opening, approving or merging pull requests using their own account.
- Never impersonate the maintainer, change Git identity or signing settings, use their signing keys, or add AI author, co-author or sign-off trailers. Leave a reviewable diff and report what you verified.
- Use the existing checkout in isolated cloud tasks. Create a worktree only if explicitly requested. Preserve unrelated changes.

## Development

- Use Node 22.12+ on the 22 line or Node 24 and npm. Install with `npm ci`. Keep source in `src/` and edit config templates in `stubs/`. The build generates `dist/`.
- Run migrations against disposable copies only during verification. The CLI can rewrite manifests, run installs and change templates in place.
- Check file discovery and conversion together. Preserve unrelated classes, Angular expressions and unsupported attributes. Cover base and responsive attributes in both orders and check a second pass leaves the result unchanged.
- Add a regression case for a bug. For changes to supported behavior, update the mapping examples and README where relevant.
- Use [Code Simplifier](.agents/skills/code-simplifier/SKILL.md) for a readability pass over changed TypeScript before final verification. Keep migration behavior intact.
- Follow the [verify skill](.agents/skills/verify/SKILL.md) for CLI changes. Run `npm run verify`, package review, Angular compilation and browser checks before handoff. Report failed or unrun checks explicitly.
- See [adding a directive](.agents/skills/add-directive/SKILL.md) and [reviewing migrations](.agents/skills/review-migration/SKILL.md) for focused checks.
