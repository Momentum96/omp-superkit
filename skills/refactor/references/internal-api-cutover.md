# Migrate callers then delete legacy APIs

Use this for a coordinated internal API change when no supported consumer needs the old contract. If a public consumer, older reader, or persisted format might still depend on it, use the [change-risk method](../../review-work/references/change-risk.md) before choosing what can be removed. Keep and document a required compatibility path or one whose safety remains unverified.

1. Inventory callers, exports, tests, docs, and examples for the old API. Check that none depends on the old contract outside this migration.
2. Migrate every caller, then remove the old API, its alias, and any obsolete adapter in the same wave. Do not leave a shim for migrated internal callers.
3. Update tests for the new contract and preserve tests of behavior that must not change. Remove obsolete implementation-only assertions only with the [test retention proof](../../programming/references/testing/junk-classes.md). Verify that no references still use the old API and exercise the new API through a real caller.

Source and license: [Superstack attribution](../../superstack/ATTRIBUTION.md).
