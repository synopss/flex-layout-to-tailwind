---
name: review-migration
description: Review FLTT changes for incorrect class mappings, unsupported inputs, unsafe file changes, CLI regressions and missing tests.
---

Read [security](../../../docs/SECURITY.md) and [mapping rules](../../../docs/MIGRATION_RULES.md). Inspect the requested diff, including new files, and prioritize reproducible user-facing failures.

- Trace the target path, ignore rules, file writes, package manager selection and error recovery. Check that dry runs leave the fixture unchanged and report the same planned edits as application.
- Check responsive-only templates, conflicting classes, unsupported bindings, order independence, Angular control flow, whitespace and a second pass.
- Use [verify](../verify/SKILL.md) for executable checks. Inspect failing screenshots before attributing differences to test infrastructure.
- Report evidence with file and line, impact and a minimal reproduction, then name coverage gaps. Keep review local. Do not approve, push, sign or merge.
