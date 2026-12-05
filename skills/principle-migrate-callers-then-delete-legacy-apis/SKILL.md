---
name: principle-migrate-callers-then-delete-legacy-apis
description: "When a coordinated internal API change needs no backward compatibility, migrate callers and delete the old API in the same wave."
disable-model-invocation: true
---

# Migrate Callers Then Delete Legacy APIs

For this decision, `read` the full [internal API cutover procedure](../refactor/references/internal-api-cutover.md) as a bundled file, resolving the relative path from this skill's absolute directory. It owns the migration, external-compatibility, and caller-proof rules and does not require activating the Refactor skill.

Source and license: [Superstack attribution](../superstack/ATTRIBUTION.md).
