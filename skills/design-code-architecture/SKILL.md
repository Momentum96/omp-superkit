---
name: design-code-architecture
description: "Sketch and compare two designs before coding, then check the chosen boundaries during implementation."
disable-model-invocation: true
---

# Design code architecture

Use when an implementation could lock in the wrong types, module boundaries, or ownership. A mechanical change with a settled shape does not need this pass.

1. **Trace the affected systems.** Follow an actual input through its producers, consumers, state changes, and failure paths. Identify the contracts that must survive and the decisions the current design makes callers repeat.
2. **Sketch two materially different designs.** Show the core types, function signatures, module boundaries, and owner of each mutable fact. Trace the same caller and failure case through each sketch. Vary a real choice, such as which module owns the state, rather than just changing names. Include the current shape with an in-place correction if it is a credible alternative.
3. **Choose the design.** Prefer one owner per fact, one established path for each operation, and the least knowledge required of callers. Explain the deciding tradeoff and name the observation that could overturn it. For a large or contested decision, use [independent comparison](skill://superstack/references/compare.md) instead of relying on your own sketches alone. Use [Arena](skill://arena) when the user explicitly asks for Arena or to synthesize independent candidates into one design.
4. **Stay involved through implementation if requested.** Review the first caller and the point where state is written. If multiple callers need the same workaround or an invariant has acquired a second owner, revisit the sketch rather than adding another exception. Verify the chosen contract at its consumer.

Return both sketches, the selected shape and why, and the main caller or migration risk. A design-only request ends at the sketch and recommendation, not a source edit.
