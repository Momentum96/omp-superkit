---
name: maintain-formal-verification-skill
description: "Reconcile formal checks with changed code, rerun their controls, and distinguish model drift from product defects."
disable-model-invocation: true
---

# Maintain a formal verification skill

A passing check on a stale model is not evidence about the current code. Use this pass for merges, refactors, or changes that bypassed an existing project-local formal verification method. Edit only authorized models, properties, harnesses, and verification skill files; product fixes are separate.

If no reusable formal method exists, point to [Create a formal verification skill](../create-formal-verification-skill/SKILL.md). Otherwise apply [Leave or maintain a reusable method](../superstack/references/formal-check.md#leave-or-maintain-a-reusable-method) per check: establish the prior revision, reconcile covered code and contracts, rerun both controls, and update the correspondence record.

Report each check as **in sync** (mapping unchanged and pass), **updated** (mapping corrected and pass), **bug** (current mapping and feasible violation, possibly after an update), or **blocked** (precise reason). Include reviewed revisions, changes and reasons, old and current results, negative-control evidence, uncovered code, and the introducing revision when established. Give each real bug as a numbered trace and user impact; distinguish stale passes and drift errors from defects. Keep verification changes separate from any later product fix.
