# Migration trust boundaries

FLTT runs with the caller's filesystem and package manager permissions. Treat the target project and its dependencies as executable code. A project you can read safely may still be unsafe to install.

| Boundary | Behavior | Precaution |
| --- | --- | --- |
| Project edits | FLTT plans changes in memory and checks files before writing. On failure it restores or removes only regular files whose contents still match what it wrote. It reports changed, missing or linked paths as an incomplete rollback and continues with the remaining files. | Start with `--dry-run` and work on a recoverable copy. Avoid concurrent edits because checking and writing are separate operations. Inspect any rollback errors and the complete diff. |
| File discovery | Recursive traversal skips symlinks, common generated directories and paths excluded by the root `.gitignore`. Planned files must be regular files without extra hard links. | Choose a trusted target path. Ignore rules and filesystem checks do not isolate an actively changing or hostile filesystem. |
| Package installation | A project migration may invoke npm, pnpm or Yarn from the target directory. Package scripts can run and update files beyond the plan. | Use `--skip-install` to defer installation. Rollback cannot undo installer side effects, including lockfile and dependency changes. |
| Template data | The parser processes markup containing Angular expressions and arbitrary strings. The playground converts locally, writes code as text and draws diagrams from selected layout properties. | Never evaluate a pasted expression or inject user markup into the browser. Review copied output before adding it to an application. |

Use disposable projects for integration tests. Isolate installer calls from the network and real credentials. Review changes to [directory traversal](../src/migrator/folder-migrator.ts), [installation](../src/util/package-manager.ts), [file writes](../src/migrator/file-migrator.ts) and [preview rendering](../playground/preview.ts) for unintended access or execution.
