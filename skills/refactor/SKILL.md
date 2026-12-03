---
name: refactor
description: "Guides safe refactoring and cleanup with OMP-native symbol, AST and test verification."
---

# Safe refactoring

Use this skill when the user asks to refactor, simplify, extract or
restructure code. Preserve observable behavior, project boundaries and
unrelated user changes.

## Scope first

Identify the exact files or symbols, callers, tests and public contracts
before editing. Use `read` for the implementation and its owner tests. Use
`lsp` for definitions, references, implementations and diagnostics when the
language server is available. Use `ast_grep` for structural search and
`ast_edit` for codemods; use `grep` only for literal references. Check each
mounted tool command with `<tool> --help`, or use the advertised schema if the
host exposes the tool directly.

Do not widen a cleanup into a new abstraction, dependency, compatibility
layer or unrelated bug fix. If the requested outcome is clear, proceed
without an unnecessary confirmation step. Ask only when two materially
different scopes or behaviors remain unresolved.

When safety depends on an assumption about an older consumer, stored or
serialized data, or execution timing, read the
[change-risk reference](../review-work/references/change-risk.md). Identify
what must be true for the change to be safe, trace the actual consumer, and
separate what it demonstrated from what remains unverified before editing.

## Choose the smallest change

Before editing, apply [subtract-before-you-add](skill://subtract-before-you-add).
Extract a unit only when it has a real boundary or a second meaningful caller.
Introduce a new abstraction only when the current contract requires multiple
implementations.

When replacing an internal API, migrate all callers and remove the old path
in the same change. Do not leave a shim for migrated internal callers.
Preserve public contracts: keep and document any compatibility path needed
by supported external consumers or persisted formats. If that dependency
cannot be resolved, keep the path and report compatibility as unverified,
not dead code.

## Safe execution

1. Establish a baseline with the narrowest relevant owner test or executable
   scenario for the behavior the change must preserve or intentionally alter.
2. Map callers and references before renaming or moving symbols.
3. Prefer LSP rename and code actions for symbol-aware changes.
4. Preview AST rewrites before applying them.
5. Make one coherent edit, then read the complete affected files.
6. Run the owner test and a real smoke path for user-visible behavior.

Tests must assert behavior or machine-consumed structure, not prompt prose,
comments or exact wording. Do not add a test solely to pin a cleanup phrase.
Do not weaken, skip or delete a failing test.

## Stop conditions

Stop when the requested behavior is complete, all affected callers and
references are migrated, the relevant checks pass, and no OMP-incompatible
routing remains in the changed path. Report pre-existing failures separately
instead of changing scope to hide them.

Internal API cutover guidance adapts pstack; see
[pinned source and MIT notice](../superstack/ATTRIBUTION.md).
