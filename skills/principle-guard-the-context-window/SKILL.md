---
name: principle-guard-the-context-window
description: "When large outputs, long files, repeated reads, or parallel work crowd the context, cap each phase and retain only decision-relevant evidence."
disable-model-invocation: true
---

# Guard the Context Window

Context overflow degrades reasoning and can lose details during compression. Size phases and cap scope: limit files per phase, use targeted reads, and account for the size of a tool's result before requesting it.

When the host allows useful delegation, route independent bulk work to a scoped delegate and keep its concise findings and source pointers in the main thread, not its raw payload. Without delegation, apply the same limit yourself: read the relevant ranges, keep the conclusion and exact pointers, and reopen only what the next decision needs.

**Check:** Before a phase that touches many files, name the question, the file budget, and the evidence the next phase must receive. Keep the goal, constraints, decisions, open work, and evidence pointers even when dropping the raw output.

Source and license: [Superstack attribution](../superstack/ATTRIBUTION.md).
