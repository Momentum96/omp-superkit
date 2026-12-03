---
name: arena
description: "Use on explicit arena invocation or an explicit request to compare independent candidates and synthesize one artifact. Do not use for comparison or ranking alone."
---

# Arena

Compare independently produced answers to the same task, then build one coherent artifact from a selected base. This is a task workflow, not a persistent mode or permission to apply the result.

- **Use:** `/skill:arena Produce a parser design from independent drafts; keep the strongest compatible ideas.` Also use for “Compare these independently written onboarding guides and produce one guide.”
- **Don't use:** “Compare these parser designs and recommend one; don't combine them.” Use the shared comparison reference instead. A mention such as “What does the arena skill do?” does not start a run.

## Compare and synthesize

1. **Frame the run.** Read [comparison](../superstack/references/compare.md) for shared inputs, a fixed rubric, isolated runs, and comparable evidence. State the artifact, required constraints, and the observable cases that distinguish candidates. Before judging, fix the decision rule, including what to do with missing candidates, ties, and unmet requirements. For new runs, freeze it before dispatch; for supplied artifacts, set it from the task before inspecting their quality.
2. **Collect independent candidates.** Use comparable existing outputs or obtain new ones when authorized. Give new candidates the same task, relevant inputs, baseline, and permitted tools, with no access to each other's work. Keep writable outputs separate and out of the product tree. Use native OMP delegation when available and appropriate, following the live schema and completion contract; parallelism is optional. Do not change model or provider settings or assume spend or data-sharing permission. Record missing and invalid outputs, including why each is unusable. Never fabricate a candidate or score. Proceed with fewer candidates only if at least two comparable ones remain and the missing-output rule still permits a decision.
3. **Select a base.** Read each usable artifact in full and judge it criterion by criterion using the same checks. Cite concrete evidence for the selection and name its tradeoffs. A read-only cross-judge may independently apply the same rubric when useful and available; record whether one ran and resolve material disagreements with evidence, not voting. If the evidence ties, report the tie; a predeclared tiebreaker may choose a working base without making it a winner. If there is no defensible base, report the result as inconclusive and identify what would resolve it rather than forcing a synthesis.
4. **Graft selectively.** Keep the base's coherent structure and invariants. Incorporate a strength from another candidate only if specific evidence supports its benefit and it fits those invariants and the task. Adapt it to the base rather than pasting it wholesale. Reject incompatible or unsupported ideas and say why. If the base already has the supported strengths, keep it intact; no graft is required for its own sake.
5. **Verify the artifact.** Check the actual synthesized artifact against the original rubric and applicable shared cases, including interactions introduced by grafts. Candidate checks do not prove the synthesis. If a graft causes a failure, repair or remove it and recheck the affected behavior. Report failed or unrun checks; do not call the artifact verified when required evidence is missing. Return the result as requested, in the reply or an authorized artifact location. Apply it to the product only when implementation is separately authorized, and verify the integrated result on its own.

Deliver one artifact when a base can be selected, plus a short synthesis note: comparison evidence, base and rationale, grafts with their sources, significant rejections, missing candidates or unresolved tradeoffs, and the final checks and their outcomes.
