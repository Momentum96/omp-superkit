---
name: correct
description: "Use when asked to prevent a mistake from recurring or when the same mistake is observed in at least two cases. Enforce the invariant at its owner and check a real bad case against a comparable valid one."
---

# Correct

Use this when the user explicitly asks to prevent a mistake from recurring, or when at least two observed cases violate the same invariant for the same reason. For an explicit prevention request, one real counterexample can establish what must be prevented; do not wait for another incident. If inferring recurrence, cite distinct observed cases from the affected code, relevant history, reviews, or regressions. One incident mentioned twice, or similar symptoms with different causes, do not establish a repeat.

1. Name the invariant, the supported behavior it must preserve, and where the mistake first becomes possible. Trace the actual input or change through its callers to the owner of that decision. Reuse one real bad input or change as the counterexample.
2. Pick the smallest enforcement that prevents the mistake at its source. First prefer a single owner or supported path: remove the duplicate decision or route callers through the existing boundary. If that leaves an invalid state expressible, use a type or constructor that rules it out. If misuse still compiles, use a narrow rule in the project's checker if it can reject the precise pattern and name the supported alternative. For observable behavior that cannot be enforced there, use the owner test. Follow the [testing contract](../programming/references/testing/README.md) and reuse or extend existing coverage rather than duplicating it. Guidance is for judgment that cannot be enforced mechanically, not a substitute for enforcement or permission to rewrite `AGENTS.md`.
3. In an implementation task, prove the enforcement with the real bad case and the closest comparable valid one. Show the former could get through or failed too late before, and is now impossible, rejected for the intended reason, or caught by the owner check. Show the latter still passes the same boundary and retains the supported behavior. Stop once those observations establish the protection; do not pursue unrelated mistake classes.

For a retrospective or proposal, recommend the enforcement point and the bad/valid cases without editing. If the evidence does not establish the shared mistake (or a real counterexample for an explicit request), stop rather than adding a rule on suspicion. If proof cannot be run within scope, distinguish the missing check from demonstrated prevention.

**Use:** CSV and JSON import both accepted an empty recipient list, which failed later at dispatch. Put the invariant in the parser they share and have dispatch consume the parsed nonempty type. Replay one actual empty list and a comparable nonempty list: the empty list is rejected at import and the nonempty list still delivers. If only the CSV incident has happened but the user explicitly requests prevention, that one real input can justify the same owner-level protection if the source trace shows it owns the invariant.

**Do not use:** A user asks only to fix one broken import, and two log lines record the same empty-list incident. Follow the ordinary bug-fix workflow; the two lines neither prove recurrence nor authorize an instruction-file change.

## Source

Adapted from pstack's `correct`; see [Superstack attribution](../superstack/ATTRIBUTION.md).
