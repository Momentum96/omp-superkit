---
name: principle-fix-root-causes
description: "When debugging, trace the symptom to the first wrong decision and fix its owner; guard only states that can legitimately occur."
disable-model-invocation: true
---

# Fix Root Causes

Fix the fault, not the place where it surfaced. The root cause is the first place the system did something it should not do, or failed to handle a state it should handle.

- Reproduce first when practical. Ask “why” until the answer is a wrong decision in the code. When stuck, instrument within scope and read the actual state.
- Ask whether the state that triggered the symptom is legitimate. If it is, handle it where the code broke. If it should never exist, a check there hides the bug, so find what produced it. Guards, retries, swallowed errors, clamped values, and discarded state can all hide a bug.
- Fix the pattern, not the instance. Find every affected place with the same fault. Verify that the original case now works and that a legitimate neighboring case still works.
- If the deciding fact took a deep dig, propose the cheap, always-on signal that would have shown it at first look.

**Check:** Before clamping an unexpected value, trace its origin. If the producer violated its own contract, correct the producer. If the value is legitimate, handle it at the boundary that owns its meaning. If the user asked for a diagnosis only, report the cause without patching.

See [Debugging](../debugging/SKILL.md) for the full evidence workflow.

Source and license: [Superstack attribution](../superstack/ATTRIBUTION.md).
