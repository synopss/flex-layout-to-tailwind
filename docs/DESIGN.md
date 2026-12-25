# CLI design

The maintainer needs to know which files will change, what FLTT did and what still needs attention.

## CLI

Run `node dist/main.js --help` after building. In an interactive terminal, FLTT can ask for the target path. For scripts and JSON output, pass `--input` explicitly.

| Intent | Example | Effect |
| --- | --- | --- |
| Preview a migration | `fltt --input ./app --dry-run --json` | Report a plan without editing files or running an installer. |
| Migrate one template | `fltt --input ./app/src/card.html` | Edit just that file. |
| Keep project setup intact | `fltt --input ./app --templates-only` | Convert templates in the directory tree. |
| Review dependency edits first | `fltt --input ./app --skip-install` | Apply file changes including package edits. The maintainer installs dependencies later. |

For a new setup, `--tailwind 3` or `--tailwind 4` selects the major version. An existing supported Tailwind major takes precedence and a conflicting request fails. Keep forced installation opt-in. The `--forceInstallDependencies` flag conflicts with `--skip-install`.

The text report lists the template count, paths that change, the install command when applicable and warnings. Use `--debug` to inspect skipped paths. The JSON report includes `dryRun`, `templates`, `changes`, `skipped`, `warnings` and `install`. Check the exit status first. A successful command can still report unresolved bindings.

FLTT highlights changed paths and commands in interactive terminals. Yellow `Review:` labels flag warnings and red `Error:` labels flag failures. Set `NO_COLOR=1` to disable styling. JSON, CI logs and redirected streams stay plain. Redirecting stdout still allows warnings on an interactive stderr to use color.
