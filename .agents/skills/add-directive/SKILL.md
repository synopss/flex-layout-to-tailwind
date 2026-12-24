---
name: add-directive
description: Extend FLTT with a Flex-Layout directive or responsive variant, from literal validation to user documentation.
---

Read [migration rules](../../../docs/MIGRATION_RULES.md). Establish the upstream static and responsive behavior and identify which values require manual review.

1. Add a failing source example with expected classes, plus unsupported, bound and mixed-breakpoint cases. Check reordered attributes and repeat conversion.
2. Update the registry in `src/util/flex-layout.ts`, validation in `src/converter/literals.ts` and the relevant converter. Preserve source text outside changed attributes. Give unsupported values a named warning.
3. Exercise the built CLI on a disposable file and compare the rendered original and migrated layouts if the rule affects presentation. Keep the playground examples and diagrams accurate about what they model.
4. Update the README matrix and mapping guide. Follow [verify](../verify/SKILL.md) and report uncovered cases. Leave all Git actions to the maintainer.
