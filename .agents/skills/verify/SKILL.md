---
name: verify
description: Verify FLTT migration or CLI changes using the built executable, disposable projects and Angular template compilation. Use before handing off behavior changes or when investigating a migration regression.
---

# Verify FLTT

Work from the repository root with Node 22.12+ on the 22 line or Node 24. Use `npm ci` when dependencies are absent or the root lockfile changed. In a sandbox with a read-only home, pass `--cache /workspace/.npm` to npm install commands if that workspace is writable.

1. Reproduce the issue with a minimal template. For an attribute change, include a file containing only the affected directive. Add a case to the relevant `src/**/*.spec.ts` or [CLI tests](../../../tests/integration/cli.test.ts). Run focused converter checks with `npm run test:unit -- src/converter/converter.spec.ts`.
2. Run `npm run verify`. This checks types, lints the source, builds the executable and runs the Vitest unit and integration projects. Check that both projects ran and the command succeeded. To rebuild and isolate the CLI tests, run `npm run test:integration`.
3. Run `npm ci --prefix tests/angular` when its dependencies are missing or its lockfile changed. Run `npm test --prefix tests/angular`. Confirm strict Angular 20 template checking and Tailwind 4 CSS generation. The CLI integration suite uses a simulated installer. Run `npm run review` to check documentation and package contents.
4. Install browser fixture dependencies with `npm ci --prefix tests/visual` on first use or after lockfile changes. Run `npm run playground:build` and `npm run test:visual` with Chrome or Chromium available. Set `CHROMIUM_PATH` for a nonstandard executable. Check `tests/visual/artifacts/` for failing image comparisons.
5. For a changed conversion, inspect the first-pass markup, including existing classes and bindings, and verify a second pass leaves it unchanged. Try alternate attribute order and unsupported input. For project setup, compare the manifest, config and stylesheet too. Use only disposable test directories. Never point `--input` at this checkout or a user's working app for testing.
6. Review `git diff --check` and `git status --short`. Report the actual checks, any failures and what remains unverified. Compilation alone does not demonstrate visual equivalence or live package installation. Leave Git history and all remote actions to the maintainer.
