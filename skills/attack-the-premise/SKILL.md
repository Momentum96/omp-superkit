---
name: attack-the-premise
description: "Use before another patch when two materially different attempts relied on the same premise and failed the same check. Test that premise directly and stop patching if the evidence cannot distinguish it from an alternative."
---

# Attack the Premise

Pause before the next patch when two different attempts made the same assumption and left the same behavior check failing. Two unrelated errors, or two runs of the identical command against unchanged inputs and code, do not meet this trigger. Keep diagnosing those failures normally.

1. Identify the two attempts and the check they both failed. Write the shared premise as one falsifiable sentence about the failing case.
2. Say what you would observe if the premise held and what you would observe if it did not. Use the smallest authorized probe on the failing input, or reuse an actual observation from that case if it already distinguishes the alternatives. Use runtime evidence for a disputed runtime fact. A debugger is not required if existing traces or a smaller probe answer the question. A failure count alone does not identify its source; split the signal by the caller, input, or state that the premise predicts.
3. Compare the prediction with the observed result. If it contradicts the premise, rule out further fixes that rely on it and trace the first divergence to the owner of the behavior. If it supports the premise, the premise alone still does not justify another patch: identify what the attempts missed and use evidence to choose a different next action. Keep any fixes within the authorized task.
4. If the observation is unavailable or inconclusive and no permitted probe can distinguish the alternatives, stop this branch. Identify the missing observation and what it would distinguish. Resume patching only when evidence distinguishes the alternatives and supports the next change.

**Use:** A retry guard and a retry delay both fail the same duplicate-send check, and both assume the second send comes from the retry handler. Trace one failing event ID at both sends. Two calls from the retry handler support that premise; a second call from the replay handler disproves it and redirects investigation to who owns delivery across the two handlers. The count of two alone cannot choose between them.

**Do not use:** Running the unchanged duplicate-send check twice yields the same result, or a retry change fails that check and an unrelated import change fails a type check. Neither establishes two distinct attempts at one failure based on one premise.

## Source

Adapted from pstack's `principle-attack-the-premise`; see [Superstack attribution](../superstack/ATTRIBUTION.md).
