---
name: code-simplifier
description: Simplify FLTT TypeScript for human maintainers while preserving behavior. Use for readability refactors and the final pass over newly written or changed code.
---

# Simplify FLTT code

Write for a TypeScript maintainer new to FLTT. They should be able to trace a migration, explain why a rule applies and find where to change it.

## Choose a small scope

Start with the requested code or the current change. For a broad refactor, work through one related set of decisions at a time. Read the relevant [migration rules](../../../docs/MIGRATION_RULES.md) and tests first. Identify a case that converts and one that must stay untouched. Keep suspected behavior fixes separate from cleanup.

## Make the decisions visible

- Use names that identify the directive, CSS property or migration decision. Replace nested ternaries and dense conditions with named decisions or early returns. Preserve short-circuiting where evaluation can throw or mutate state.
- Keep the main workflow readable from top to bottom. Separate detection, validation and edits when a reader would otherwise have to track all three at once. Keep related rules near each other and avoid wrappers that merely restate a single operation.
- Name complex patterns and include examples of accepted and rejected inputs. Explain surprising Angular or Tailwind behavior beside the rule that depends on it. Prefer explicit code even when it takes more lines.
- Make precedence and mutation clear. For example, when both `fxShow` and `fxHide` target one alias, name the conflict and keep the affected display inputs together. An empty attribute still counts as present. A truthiness check would silently change this rule.

## Check the result

Compare the original and revised behavior on the same fixtures. Preserve exact markup, class order, warnings, unsupported inputs, breakpoint priority and parent-child dependencies. Check both attribute orders and a byte-identical second pass. For setup changes, compare dry-run reports with applied edits on disposable copies, including failure paths.

Run focused tests after each pass and follow [verify](../verify/SKILL.md) before handoff. Review the diff for unrelated churn. Summarize which decisions are easier to follow and report any unverified behavior.

Adapted for FLTT from the approach in [Sentry's Code Simplifier](https://github.com/getsentry/skills/blob/main/skills/code-simplifier/SKILL.md) and [Anthropic's original agent](https://github.com/anthropics/claude-plugins-official/blob/main/plugins/code-simplifier/agents/code-simplifier.md).
