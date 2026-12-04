---
name: explain-how-code-works
description: "Explain how code works, where behavior belongs, and which contracts hold."
disable-model-invocation: true
---

# Explain how code works

Read the code to give an engineer unfamiliar with this part of the project a working mental model. Do not change it. If the question could refer to several paths but one is clearly likely, state which one you are tracing and proceed.

1. Start with a real input or entry point. Follow it through the code that owns the decision and across relevant process, module, or storage boundaries. End at what the caller or user sees. Trace the exact path for the case they asked about rather than listing all the machinery nearby.
2. Name who owns each important state change. Explain inputs, outputs, invariants, and relevant failure branches. For a placement question, show which layer already owns the rule, how its callers depend on it, and why that supports the recommended placement.
3. Lead with the mental model, then walk the example. Cite the key source locations and separate code-derived behavior from anything actually observed at runtime. If a branch cannot be settled from the available evidence, say which one and why.

If a permitted read-only delegate can investigate the question in one pass, give them the same scope and ask for the explanation itself, not a pile of notes. Present that account with light edits for clarity or conversation context. Otherwise do the work directly. For historical motivation rather than the mechanism, use [design rationale](../explain-design-rationale/SKILL.md).
