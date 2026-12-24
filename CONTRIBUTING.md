# Contributing to FLTT

Any contribution to improve the Angular Flex-Layout to Tailwind migrator is highly appreciated.

## Got a Question ?

Start with the [README](README.md) and [product scope](docs/PRODUCT.md).

Before you ask a question, it is best to search for existing [Issues](/issues) that might help you. In case you have found a suitable issue and still need clarification, you can write your question in this issue. It is also advisable to search the internet for answers first.

If you then still feel the need to ask a question and need clarification, we recommend the following:

- Open an [Issue](/issues/new).
- Provide as much context as you can about what you're running into.
- Provide project and platform versions (nodejs, npm, etc), depending on what seems relevant.

We will then take care of the issue as soon as possible.

## Contributing

### Legal Notice
When contributing to this project, you must agree that you have authored 100% of the content, that you have the necessary rights to the content and that the content you contribute may be provided under the project license.

### Found an Issue?

If you find a bug in the source code, you can help by submitting an issue. You can also submit a pull request with a fix.

#### Submitting an Issue

Before you submit an issue, please search the issue tracker. An issue for your problem may already exist and has been resolved.

Fixing all the issues as soon as possible is a goal, but before fixing a bug context needs to be shared to help to reproduce the issue. It saves a lot of time.

A minimal reproduction allows to quickly confirm a bug as well as confirm that we are fixing the right problem.

#### Submitting a Pull Request

- Run the verification steps below and describe the behavior you checked.
- Follow the [commit message convention](https://www.conventionalcommits.org/en/v1.0.0/) (`type: subject`)

### Want to create a New Feature ?

You can start contributing on an opened issue. For that, fork the project and create a pull request linked to that issue.

If you don't find an Issue for your idea of Feature, before even starting to work on it, open an [Issue](/issues/new). We'll take a look and decide if the feature is needed or not to avoid you to lose time if we don't want to add that kind of feature.

## Local verification

Use Node.js 22 (22.12 or later) or 24, npm and Chrome or Chromium. Set `CHROMIUM_PATH` if the browser is outside the default locations. From the repository root, run the following checks on a fresh checkout.

```sh
npm ci
npm run verify
npm run review
npm ci --prefix tests/angular
npm test --prefix tests/angular
npm ci --prefix tests/visual
npm run playground:build
npm run test:visual
npm run benchmark
```

Write Vitest suites in TypeScript. Vite transforms the tests. TypeScript checks types and builds the standalone Node executable. Rebuild the CLI before running the Angular or browser suites against changed source. Each fixture has a separate lockfile so the legacy Angular baseline stays isolated from the modern compiler.

| Command | What it checks |
| --- | --- |
| `npm run verify` | Type checking, lint and `npm test` |
| `npm test` | CLI build and both root Vitest projects |
| `npm run test:unit` | Converter tests without a build |
| `npm run test:watch` | Converter tests in watch mode |
| `npm run test:coverage` | V8 coverage for unit tests |
| `npm run test:integration` | CLI build and disposable migrations with a simulated installer |
| `npm run review` | Documentation links, directive list and npm package contents after a build |
| `npm test --prefix tests/angular` | Strict Angular 20 compilation and generated Tailwind 4 CSS |
| `npm run test:visual` | Browser comparisons of Angular 15 Flex-Layout and Tailwind 3 plus the built playground |
| `npm run benchmark` | One warmup and ten dry runs on 100 temporary templates, reporting median, p90 and peak process memory |

Browser comparisons check a representative fixture at nine widths. Inspect failures in `tests/visual/artifacts/`. Test additional layouts in the application, especially custom styles, dynamic directives and global resets. The fixtures use pinned dependencies and skip live installation in migrated apps.

Use `npm start -- --help` for the development CLI and `npm run playground` for interactive examples. Read the [CLI design](docs/DESIGN.md) and [migration precautions](docs/SECURITY.md) before testing on a project.

## Maintenance and review

[CI](.github/workflows/ci.yml) runs on pushes and pull requests to main, on demand and each Monday at 06:18 UTC. The Node 24 job also records a benchmark artifact and checks unused declarations. Weekly and manual runs add coverage, an outdated package report and a production audit. Compare benchmarks on similar machines and Node versions before attributing changes to the code.

The optional [advisory review](.github/workflows/review.yml) runs only for same-repository pull requests when the maintainer sets the repository variable `FLTT_AI_REVIEW` to `true` and GitHub Models is available. It sends up to 20,000 bytes of selected source and test changes to GitHub Models. Results are saved as a seven-day artifact. The job cannot approve, merge or push.

For agent-assisted work see the [verification](.agents/skills/verify/SKILL.md), [directive](.agents/skills/add-directive/SKILL.md) and [review](.agents/skills/review-migration/SKILL.md) guides. The maintainer owns commits, signing, pushes and release decisions.
