---
name: assess-change-impact
description: "Trace what a change could break beyond its diff and test the key compatibility or runtime premise on the real consumer."
disable-model-invocation: true
---

# Assess change impact

Use this for “What else could this change break?” Apply the [targeted change-risk method](../review-work/references/change-risk.md) to the named diff or design, not as a general review.

Prioritize the one or two safety premises by likelihood and consequence, not by how unfamiliar the code looks. Seek the strongest affordable evidence: unsupported assertion → source with `file:line` and pinned version → traced reason the bad path cannot occur under stated assumptions → real-code test or reproduction → reproduction in the running app. For a wide change, independent readers can help when delegation is allowed; combine their evidence, not their votes.

Return **What changed**, **Safety premise and proof level** (input, version, invocation, expected versus observed result, or **unproven**), **Confirmed risks** (mechanism, `file:line`, likelihood, impact), **Cleared cases** (scope and evidence), and **Before merge** (the cheapest remaining useful check and how to run any reproduction). List plausible but unverified risks separately. When choosing or implementing a compatibility change, use the [shared decision-and-evidence format](../review-work/references/change-risk.md#compatibility-and-blast-radius-test-the-safety-premise).
