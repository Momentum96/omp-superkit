---
name: refactor
description: "Guides safe refactoring and cleanup with OMP-native symbol, AST and test verification."
disable-model-invocation: true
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

Read bundled Markdown relative to this skill's absolute directory without
invoking another skill. Before editing, apply
[Subtract Before You Add](../principle-subtract-before-you-add/SKILL.md).
Inspect existing indirection and mutable state using the
[reader-load procedure](../principle-minimize-reader-load/SKILL.md).
Pick the smallest target shape that reduces one of those burdens before
considering a new layer. Keep code whose shape is already clear and local.
Extract a unit only when it has a real boundary or a second
meaningful caller. Introduce a new abstraction only when the current
contract requires multiple implementations. If a move changes a function
contract or state owner, settle the target signatures and ownership first
using [Design code architecture](../design-code-architecture/SKILL.md).

For an internal API cutover, read the bundled
[cutover procedure](references/internal-api-cutover.md).

## Safe execution

1. Pin the current behavior with the narrowest relevant owner test or
   executable scenario before moving code. If none covers that behavior,
   establish the pin first. Keep intentional behavior changes separate.
2. Map callers and references before renaming or moving symbols.
3. Prefer LSP rename and code actions for symbol-aware changes.
4. Preview AST rewrites before applying them.
5. Make one coherent edit per unit. Read the affected files and spot-check
   literal rename references in strings, prose, and back-references a
   symbol-aware tool may miss. Run the behavior pin after each completed
   unit, including a single-unit refactor. For dependent changes, follow
   [verifiable units](../principle-sequence-verifiable-units/SKILL.md) and
   proceed only after the preceding unit passes. Keep a coordinated
   internal API cutover in one unit.
6. Run a real smoke path for user-visible behavior on the final result.
   For a larger reshape, also prove old and new behavior equivalent through
   the affected entry points: compare outputs on the same inputs, replay a
   baseline recording, or run the same real-surface scenario before and
   after. Compilation or lint alone is not equivalence proof.

Test observable behavior or machine-consumed structure. Preserve assertions
about exact output when that output is part of a supported contract. Do
not pin incidental wording in prompt prose, comments, or cleanup text.
Do not weaken, skip or delete a failing test to get green. An internal API
cutover may remove an obsolete implementation-only assertion only with the
retention proof in the cutover procedure, while preserving supported behavior
coverage. A failure on the unchanged baseline remains a separate finding.

## Stop conditions

Stop when the behavior pin and relevant checks pass, affected callers have
migrated, and the changed path is easier to understand. Report the concrete
reader-load delta: what forwarding layer, duplicated decision, or hidden
state a reader no longer has to trace. If nothing becomes easier to trace,
undo only your separable refactor or leave that candidate unapplied. Do not
undo user edits. Report pre-existing failures separately.

Internal API cutover guidance adapts pstack; see
[pinned source and MIT notice](../superstack/ATTRIBUTION.md).
