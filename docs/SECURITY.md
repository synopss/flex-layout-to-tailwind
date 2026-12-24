# Migration trust boundaries

FLTT runs with the caller's filesystem and package manager permissions. Treat the target project and its dependencies as executable code. A project you can read safely may still be unsafe to install.

| Boundary | Behavior | Precaution |
| --- | --- | --- |
| Project edits | FLTT plans changes in memory. Before writing, it checks that each file still matches the plan. On failure it attempts to restore edited files and remove files it created. | Start with `--dry-run` and work on a recoverable copy. Avoid concurrent edits. Inspect any rollback errors and the complete diff. |
| File discovery | Recursive traversal skips symlinks, common generated directories and paths excluded by the root `.gitignore`. Planned files must be regular files without extra hard links. | Choose a trusted target path. Ignore rules and filesystem checks do not isolate an actively changing or hostile filesystem. |
| Package installation | A project migration may invoke npm, pnpm or Yarn from the target directory. Package scripts can run and update files beyond the plan. | Use `--skip-install` to defer installation. Rollback cannot undo installer side effects, including lockfile and dependency changes. |
| Template data | The parser processes markup containing Angular expressions and arbitrary strings. The playground converts locally, writes code as text and draws diagrams from selected layout properties. | Never evaluate a pasted expression or inject user markup into the browser. Review copied output before adding it to an application. |

Use disposable projects for integration tests. Isolate installer calls from the network and real credentials. Review changes to [directory traversal](../src/migrator/folder-migrator.ts), [installation](../src/util/package-manager.ts), [file writes](../src/migrator/file-migrator.ts) and [preview rendering](../playground/preview.ts) for unintended access or execution.
