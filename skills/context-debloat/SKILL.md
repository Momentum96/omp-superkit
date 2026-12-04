---
name: context-debloat
description: "Audit and reduce agent context in a repository: move enforceable prose into checks, remove same-request prompt duplicates, and use blinded ablation before retiring judgment guidance or skills."
---

# Context Debloat

Use for requests such as “audit everything the agent reads,” “remove only duplicates across all model presets,” or “prove which skills earn their context.” An assessment is read-only. A duplicates-only request authorizes removing proven second copies, not retiring a skill, rewriting model behavior, or starting a paid eval. A normal product refactor is not a context audit.

## Inventory the context that actually arrives

1. Fix the scope, exclusions, host, model catalog, and entry points. Inventory the in-scope rules, skills, architecture/spec documents, and prompt builders with their UTF-8 byte sizes. Mark each as **injected**, **advertised only**, **read on demand**, or **not loaded by this host**; retain explicit exclusions even if the files look like agent rules. Reference-only `dots/AGENTS.md` was out of scope in the OMP example.
2. Classify each actionable claim: **restates an existing contract** (name the owner), **mechanically enforceable** (name the missing check), or **judgment** (state the decision the text can change). Separate overlapping context from the same instruction legitimately shipped to different models or roles.
3. Establish the baseline at the final consumer. For prompts, record the byte size of the affected block and, where available, the complete request. Inspect system/developer messages and native tool descriptions separately. Text present in source, in a model's render, in a skill catalog, and in the provider request are different observations.

## Remove only what the evidence supports

- For enforceable prose, first make the nearest real type, API, lint, or test reject the bad case and still accept a relevant valid case. Run the real entry point or CI-equivalent check. Remove the prose only after identifying its executable replacement; retain short rationale if it guides a decision no check can make.
- For duplication, keep one owner in each affected request. Remove a copy only when the surviving instruction has the same scope and actually arrives in that request. Keep native tool arguments, defaults, approval and scheduling semantics, custom templates, and specialist boundaries. A shared sentence in two source files is not evidence of a duplicate on the wire.
- Prefer a compact router plus the applicable playbook on demand over automatic full-text injection. Preserve explicit native skill delivery, selections made by the user, branch activation/restore, and real tool access. Verify both the short automatic request and the tool-result turn that carries the full selected playbook. Do not silently swap a model or remove a profile for the sake of fewer bytes.

## Ablate guidance before deleting it

When asked to prove retention, use [blinded comparison](skill://superstack/references/compare.md). Before any candidate output, select **one or two real tasks** with objective probes and stress cases. Choose work hard enough to force the decisions the text claims to improve. For an optimization workflow, prefer a real bottleneck with a fixed measurable target, representative data, and preserved behavior over a toy change both arms can solve. Record the rubric, handling of invalid runs, and retention rule up front; for example, on a 0–10 scale retain the larger set only if its median beats the smaller by at least 2 points.

- Freeze clean revisions differing only in the text under test: **A** current full context; **B** domain-specific guidance only; **C** minimal root guidance, no additional skills or documents. Hold non-treatment policies constant. Before scoring, prove that every arm can edit and build the same real target in its isolated environment. Use the same toolchain, workload, model/effort, permissions, and limits. If one arm cannot edit or build before the task starts, fix the common harness and restart the affected comparison; do not score an environment handicap as a result.
- Run each task **three times per condition** in fresh contexts and separate writable workspaces. Lock any user-selected model and its role, including an exact judge such as GPT‑6.2‑sol; report unavailability rather than substituting. Audit actual injected text, file reads, and tool receipts for leakage between conditions. A listed or injected file is not a file the agent opened.
- Use automated probes and a separate blinded judge, using a different vendor where authorized and available and reporting any independence limit. A prose score cannot override a failed required probe. Randomize neutral labels; pass only sanitized diffs and built artifacts with the fixed task and rubric. Strip branch names, SHAs, notes, treatment identifiers, and revealing provenance without removing behavior the rubric grades. Keep transcripts for the separate leak audit. Reveal the mapping only after scores are recorded.

## OMP verification and delivery

In `omp-superkit`, trace `renderPreset` → `before_agent_start` → `before_provider_request` → provider messages and tool definitions. Exercise the full preset catalog in the renderer, including dormant entries without enabling their selection. Check live selectable profiles, main/child roles, direct and Eval-exposed tools, a restricted or tool-free turn, and any affected aliases, fallback, or continuation path. A local scripted provider can prove delivery, not model behavior. For example, remove a second `todo` instruction only if the active profile says to pair the update with a real call; leave the native phase and item rules untouched. When Superstack routing changes, exercise an explicit `/skill:superstack` call and a real `read` of the Moonshot reference.

Report the inventory and byte deltas, each removal with its surviving owner or executable check, and actual verification. If an ablation ran, include per-task scores and medians, unopened files distinguished from injected ones, concrete help or harm, and limits. Apply the preregistered deletion rule only to valid comparisons and authorized changes. Encode recurring mechanical failures as probes or lint, not new boilerplate. Never infer that a skill is useless from an easy task, a missing read, or payload size alone.
