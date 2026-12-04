---
name: audit-agent-guidance
description: "Classify agent-facing prose, replace enforceable claims with real checks, and use blinded ablation to justify judgment guidance."
disable-model-invocation: true
---

# Audit agent guidance

Review unstructured text addressed to agents. Default the inventory to the repository; honor any narrower paths or read-only scope. Follow [Context Debloat](skill://context-debloat) for the inventory, de-duplication, executable replacements, and blinded ablation protocol.

## 1. Inventory and classify each claim

Include the in-scope `AGENTS.md` or equivalent root instructions, active harness rules and skills, and architecture or specification documents that agents read. Use the classifications and actual-delivery checks in [Inventory the context](../context-debloat/SKILL.md#inventory-the-context-that-actually-arrives).

## 2. Enforce before deleting

Use [Enforce recurring rules](skill://principle-enforce-recurring-rules) and Context Debloat's [removal criteria](../context-debloat/SKILL.md#remove-only-what-the-evidence-supports). If only essential guardrails remain, stop after enforcement and cleanup. Do not move prose into always-on context merely to shrink another file or use an experiment to weaken required safety, security, or project rules.

## 3. Ablate surviving judgment when warranted and authorized

Use [the ablation protocol](../context-debloat/SKILL.md#ablate-guidance-before-deleting-it) for a requested comparison. If scope ends at cleanup, or isolation or judging is unavailable, report eligible claims and the gap instead of claiming an experiment. This skill does not authorize extra providers, spending, or data transfer.

## 4. Deliver and prune by the rule

Use Context Debloat's [delivery contract](../context-debloat/SKILL.md#omp-verification-and-delivery). Return findings and proposed changes for an audit-only request; otherwise name what was actually removed and where the remaining guidance lives.
