---
name: cross-review-code-changes
description: "Challenge a change or design with independent adversarial probes and report only findings reproduced against the intended behavior."
disable-model-invocation: true
---

# Cross-review code changes and designs

Break the claim, not the working tree. This is a scoped review, not permission to apply fixes or run the full review gate. Read the [counterexample standard](../review-work/references/change-risk.md#counterexamples-challenge-the-claim).

1. **Frame:** use the named target. Otherwise scope the diff from its merge base with the repository's base branch through the working tree. Read the request and relevant commits or PR description. Restate the intended result and what would disprove it. Resolve material ambiguity before treating an observation as a finding.
2. **Fan out:** when allowed, give independent reviewers the same scope, baseline (including scoped uncommitted changes), intent, and probe permissions. Keep each scratch repro isolated and out of the product tree. Give them the same challenge: return only demonstrated behavior with the exact command or steps, actual output, and expected output derived from the intent. For a design or plan, use a representative prototype or a probe of the current tree and label what it establishes. No finding is a valid result. If independence or execution isn't available, state the reduced coverage; do not simulate reviewers.
3. **Verify:** rerun each candidate reproduction against the stated baseline and confirm it actually breaks the intent. Keep all verified findings, merging duplicate root causes; don't pick a winning reviewer. Drop style judgments, speculative future failures, commands that don't reproduce, and setup failures unrelated to the claim. A valid review can end with no surviving findings; this does not prove overall safety.

Return **Intent**, **Findings** (title, entry point and baseline, exact repro, expected and observed behavior, why it violates intent, and which reviewers found it), and **Dropped** (per-reviewer counts and reasons). Say **no verified findings** when none survive and name any untested or blocked paths. Leave the code unchanged.
