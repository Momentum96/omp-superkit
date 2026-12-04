---
name: solve-open-ended-tasks
description: "Design and run an auditable playbook when no narrower workflow fits, with a baseline, hypothesis loop, and decision trail."
disable-model-invocation: true
---

# Solve open-ended tasks

Use for a substantial migration or multi-part change with genuine uncertainty about how to execute it. Use the narrower workflow when it already answers that uncertainty. Before changing product code, leave a reviewable playbook. Keep its phases in the current task tracker if available; do not start a new execution mode.

## Frame

Ground the work in the real input, observable behavior, and affected consumers. State a falsifiable done condition, the approximate number of affected units, blockers, and the stakes. Choose rigor by reversibility and blast radius: a reversible internal change may need one comparison, while a change to an external contract needs explicit evidence and rollback criteria. Show the framing and material tradeoffs before beginning a long run. Set a checkpoint and a stop condition for long or unattended work. Continue independent authorized work while a material decision is pending; neither a checkpoint nor silence authorizes additional spend, deployment, or irreversible changes.

## Design the playbook

Break the work into independently verifiable units, testing the riskiest unknown first. Establish the verification method and record a pre-change baseline before features land; the same observation must distinguish old and new behavior. Use [Design code architecture](skill://design-code-architecture) for a consequential shape decision, not a settled mechanical step. Parallelize only across independent seams with separate write ownership; preserve user-ordered items and real dependencies.

Write down each phase's input, hypothesis, bounded action, evidence gate, and rollback or next step. If the user asked only for a plan, stop here. Otherwise track the concrete units and apply the loop below to each.

## Run and record each experiment

1. State what would confirm or refute the hypothesis. Make the smallest authorized change that could distinguish those outcomes.
2. Observe the real artifact against the fixed baseline and gate. Inspect the output, not the worker's claim. For delegated work, have the lead or an authorized independent reviewer examine the relevant evidence. If a gate is unreliable or a worker optimizes around it, investigate the measurement and fix the common gate separately; do not weaken the pass condition to save a result.
3. Mark the unit **VERIFIED**, **NOT VERIFIED**, or **INCONCLUSIVE**. Keep an advance only when it meets the unit's bar and preserves required behavior. Discard a failed experiment's own separable changes without overwriting unrelated work. A failed or inconclusive required gate does not unblock its dependents.
4. As decisions happen, append evidence, pivots, failed attempts, and verdicts to the canonical [decision trail](skill://log-work-decisions). Use its local log unless an existing workflow owns the trail. Do not create a second ledger or commit it without authorization.

## Hand back

Check the integrated result on the real product against the original done condition; unit checks are not integration proof. Encode recurring mechanical failures with a real guard, check, lint, or test at their owner when in scope; otherwise name the missed enforcement. Return the playbook, rigor and why, decision-trail location, verified outcome, and open or inconclusive work.
