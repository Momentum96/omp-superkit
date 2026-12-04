---
name: principle-migrate-callers-then-delete-legacy-apis
description: "When a coordinated internal API change needs no backward compatibility, migrate callers and delete the old API in the same wave."
disable-model-invocation: true
---

# Migrate Callers Then Delete Legacy APIs

Use this when the new internal API is part of a simplification or refactor, no external users depend on backward compatibility, and the project can absorb the coordinated change. If the old API is still a supported contract, stop and identify the migration constraint rather than deleting it.

1. Inventory the old API's callers, exports, tests, docs, and examples. Check that none depends on the old contract beyond the scope of this migration.
2. Migrate callers to the new contract and remove the old API, its alias, and any now-obsolete adapter in the same wave.
3. Update tests to assert the new contract, and remove tests that only protect pre-refactor implementation details. Check that no references still use the old API and that a real caller exercises the new contract. Keep tests of behavior that should not change.

See [Refactor](../refactor/SKILL.md) for the safe cutover and verification workflow.

Source and license: [Superstack attribution](../superstack/ATTRIBUTION.md).
