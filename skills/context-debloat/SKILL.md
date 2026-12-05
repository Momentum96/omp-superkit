---
name: context-debloat
description: "Audit and reduce agent context in a repository: move enforceable prose into checks, remove same-request prompt duplicates, and use blinded ablation before retiring judgment guidance or skills."
disable-model-invocation: true
---

# Context Debloat

Use for requests such as “audit everything the agent reads,” “remove only duplicates across all model presets,” or “prove which skills earn their context.” An assessment is read-only. A duplicates-only request authorizes removing proven second copies, not retiring a skill, rewriting model behavior, or starting a paid eval. A normal product refactor is not a context audit.

## Inventory the context that actually arrives

1. Fix the scope, exclusions, host, model catalog, and entry points. Inventory the in-scope rules, skills, architecture/spec documents, and prompt builders with their UTF-8 byte sizes. Mark each as **injected**, **advertised only**, **read on demand**, or **not loaded by this host**; retain explicit exclusions even if the files look like agent rules. Reference-only `dots/AGENTS.md` was out of scope in the OMP example.
2. Classify each actionable claim: **restates an existing contract** (name the owner), **mechanically enforceable** (name the missing check), or **judgment** (state the decision the text can change). Separate overlapping context from the same instruction legitimately shipped to different models or roles.
3. Establish the baseline at the final consumer. For prompts, record the byte size of the affected block and, where available, the complete request. Inspect system/developer messages and native tool descriptions separately. Text present in source, in a model's render, in a skill catalog, and in the provider request are different observations.

## Remove only what the evidence supports

- For enforceable prose, use pstack's [Enforce before deleting](../audit-agent-guidance/SKILL.md#2-enforce-before-deleting). If that section is not already in context, read the bundled file from the absolute skill directory supplied by OMP; no second skill activation is needed.
- For duplication, keep one owner in each affected request. Remove a copy only when the surviving instruction has the same scope and actually arrives in that request. Keep native tool arguments, defaults, approval and scheduling semantics, custom templates, and specialist boundaries. A shared sentence in two source files is not evidence of a duplicate on the wire.
- Prefer a compact router plus the applicable playbook on demand over automatic full-text injection. Preserve explicit native skill delivery, selections made by the user, branch activation/restore, and real tool access. Verify both the short automatic request and the tool-result turn that carries the full selected playbook. Do not silently swap a model or remove a profile for the sake of fewer bytes.

## Ablate guidance before deleting it

When asked to prove retention, use the bundled [blinded comparison](../superstack/references/compare.md#blinded-evaluation) for shared evaluation setup and grading; no Superstack activation is needed. Select **one or two real tasks** with objective probes and stress cases that exercise the decisions the guidance claims to improve. For optimization guidance, use a real bottleneck with a measurable target, representative data, and preserved behavior rather than a toy both arms can solve.

- Freeze clean revisions for **A** current full context, **B** domain-specific guidance only, and **C** minimal root guidance with no additional skills or documents. Before running, prove each arm can edit and build the same real target. If an arm cannot, fix the common harness and start the affected comparison again; do not score an environment handicap.
- Run each task **three times per condition**. Keep any user-selected model and role, including the exact judge if named; report unavailability rather than substituting. Audit the raw transcripts for actual injected text, file reads, and tool receipts; keep them out of the judge packet.
- Use automated probes and a separate judge from another vendor where authorized and available; disclose independence limits. Grade sanitized diffs and built artifacts. An example retention bar is a median gain of at least two points on a 0–10 scale for the larger context, subject to the [required-probe gate](../audit-agent-guidance/SKILL.md#3-ablate-surviving-judgment-when-warranted-and-authorized).

## OMP verification and delivery

In `omp-superkit`, trace `renderPreset` → `before_agent_start` → `before_provider_request` → provider messages and tool definitions. Exercise the full preset catalog in the renderer, including dormant entries without enabling their selection. Check live selectable profiles, main/child roles, direct and Eval-exposed tools, a restricted or tool-free turn, and any affected aliases, fallback, or continuation path. A local scripted provider can prove delivery, not model behavior. For example, remove a second `todo` instruction only if the active profile says to pair the update with a real call; leave the native phase and item rules untouched. When Superstack routing changes, exercise an explicit `/skill:superstack` call and a real `read` of the Moonshot reference.

Use pstack's [audit report](../audit-agent-guidance/SKILL.md#4-deliver-and-prune-by-the-rule) and cite the affected OMP provider requests and tool receipts. Distinguish skill names advertised in the catalog, bodies injected into requests, and files fetched by tools. Never infer that a skill is useless from an easy task, a missing read, or payload size alone.
