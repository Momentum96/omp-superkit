---
name: principle-enforce-recurring-rules
description: "When an instruction or correction keeps recurring, enforce it at its owner where possible; otherwise clarify the judgment with a failure example."
disable-model-invocation: true
---

# Enforce recurring rules

If you catch yourself writing the same instruction a second time, or notice a recurring correction, ask what invariant the instruction protects. When it can be enforced, encode it as a lint, metadata flag, runtime check, or script instead of more text. Use the mechanism that owns the decision, and check a known bad case against a comparable valid one.

If the lesson needs judgment and cannot be encoded, make the instruction more prominent and add an example of the failure mode. If the fix is structural, don't duplicate it with another instruction.

**Check:** Before replacing a repeated rule with a lint, show a real violation it rejects and a valid neighboring case it accepts. If it can't distinguish them, keep the judgment and its example.

For a recurring mistake that needs a scoped correction, see [Correct](../correct/SKILL.md). Do not rewrite policies or add enforcement outside the authorized scope.

Source and license: [Superstack attribution](../superstack/ATTRIBUTION.md).
