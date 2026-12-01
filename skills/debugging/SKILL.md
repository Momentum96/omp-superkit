---
name: debugging
description: "Diagnose runtime failures, test hypotheses, and verify scoped fixes."
---

# Debugging

Start with the reported failure, existing code and logs, and the smallest safe reproduction. An investigation-only or debug-only request produces findings, not edits. An explicit “review and fix” or “debug/fix” request authorizes only the minimal root-cause fix within the named scope, plus its regression proof; it does not authorize unrelated cleanup, destructive actions, external writes, or commits. Preserve unrelated user changes and require the applicable authorization for those actions.

## Working loop

1. Identify the actual launcher, runtime, inputs and expected behavior. Inspect existing tests and logs before adding instrumentation.
2. Trace backward from the visible failure to the first wrong value, decision or state transition and the owner of its invariant. State how it produces the symptom. If plausible causes imply different fixes, choose the smallest observation that distinguishes them. A source trace can establish a deterministic mechanism; a disputed runtime cause needs relevant runtime evidence.
3. When the mechanism is still uncertain, run the smallest relevant experiment. Batch independent reads; serialize debuggee mutations. Re-observe process identity and stopped/running state before debugger actions.
4. When authorized, fix the invariant at its owner and check affected paths that share the mechanism. Capture the failing reproduction before editing when possible, then verify the same scenario and relevant checks after the fix. Don't mask unexplained failures with downstream guards, retries or fallback success. If the cause is outside your control, distinguish a contractually supported, observable mitigation from a root fix.
5. Remove only owned instrumentation and resources. Report observed evidence, remaining uncertainty and anything that could not be verified. Stop when the requested outcome and checks hold.

Keep a record of temporary files, processes, ports, scoped environment overrides and instrumentation before creating them; preserve requested evidence and verify cleanup. Ordinary code/log inspection and incidental CLI timing probes do not require a separate debug bootstrap, journal file, debugger, specialist tool or phase-reference read.

### Test the premise before trying another fix

When different fixes fail the same check and assume the same thing, pause patches. State the shared premise in one sentence and name the actual runtime observation that should differ depending on whether it holds. Run the smallest allowed probe on the failing input; compare the predicted values with what was observed. For example, if two retry fixes both assume the second send comes from the same handler, trace one event ID across both send sites and see which caller made each send. The duplicate count alone cannot tell you that. If the premise is false, follow the first divergence to its owner; if the probe cannot distinguish the cases, report what is still unknown instead of trying another fix based on that premise. This step does not require a debugger or a panel of agents.

If attempts reveal the same bad assumption or split ownership in different callers, reconsider that responsibility or interface rather than stacking patches. Use a new probe only if it can change the next action. Reuse evidence that already proves the causal chain or the fix; if the remaining gap cannot be resolved within scope, report it rather than guessing.

### Measure a change or audit a claim

For a requested baseline, before/after comparison or performance choice, use [performance comparison](references/performance-comparison.md) to measure the real workload. If the user only asks whether an existing number is trustworthy, use [eval-integrity](../eval-integrity/SKILL.md) as a read-only audit; don't start a new measurement or edit the system.

## Load references only when needed

Activation is not a document-loading phase. Start the investigation immediately from the loop above. Reuse relevant instructions already read in this session; do not reread them on each turn or load adjacent workflows. Consult the [OMP contract](../super-loop/references/omp-contract.md) only for native dispatch, result handling or workflow-state semantics not resolved by the current tool schemas and host instructions.

This conditional OMP-contract loading and same-session reuse policy applies throughout this workflow, including all referenced documents, and supersedes their unconditional OMP-contract read directives. Operation-specific reference requirements remain binding.

Read the matching runtime reference **before attaching a debugger or instrumenting that runtime**, not merely because code uses that language:

Static operations have separate triggers: read [native binary](references/runtimes/native-binary.md) before analyzing a binary without trustworthy source, and read [bundled JS binary](references/runtimes/bundled-js-binary.md) before extracting source from a bundled application, even without debugger attachment or instrumentation. Ordinary source/log inspection and CLI timing probes do not trigger these reads.

| Runtime | Reference |
|---|---|
| Python | [python](references/runtimes/python.md) |
| Node.js, tsx, Bun or Deno | [node](references/runtimes/node.md) |
| Rust | [rust](references/runtimes/rust.md) |
| Go | [go](references/runtimes/go.md) |
| Native binary without source | [native binary](references/runtimes/native-binary.md) |
| Bundled application source extraction | [bundled JS binary](references/runtimes/bundled-js-binary.md) |

Read a specialist's reference only after choosing that tool for a concrete hypothesis; tool availability is not a reason to install or invoke it:

- Structured debugger launch/attach: [DAP](references/tools/dap.md).
- Browser reproduction or browser QA: [browser QA](references/tools/browser-qa.md); use the actual installed browser skills and real rendered surface.
- Native decompilation, debugging, crafted interactions or live instrumentation: [Ghidra](references/tools/ghidra.md), [pwndbg](references/tools/pwndbg.md), [pwntools](references/tools/pwntools.md), or [Frida](references/tools/frida.md), respectively. An unavailable tool is a capability gap, not evidence or a mandatory installation.

Retry a failed reproduction or investigation step only once with a changed, evidence-based setup. If it still fails, or runtime access remains unavailable, record the exact blocked gap and stop that branch; continue only with unrelated authorized work or explicit user-directed recovery. Never retry-to-green or turn an investigation-only request into a fix.

Use methodology references when the working loop cannot resolve that specific step, rather than reading one before every phase:

| Need | Reference |
|---|---|
| Complex environment or instrumentation ownership | [setup](references/methodology/00-setup.md) |
| Hypothesis design or parallel investigation contracts | [investigation](references/methodology/02-investigate.md) |
| Intermittent failure | [flaky triage](references/methodology/03-flaky-triage.md) |
| Two inconclusive rounds, with no direct probe left or independent reframing needed | [oracle triple](references/methodology/04-oracle-triple.md), then [escalation](references/methodology/05-escalate.md) if still unresolved |
| Regression proof or fix verification is unclear | [fix](references/methodology/06-fix.md) |
| Real-surface QA procedure is unclear | [QA](references/methodology/08-qa.md) |
| Cleanup ownership or final evidence is unclear | [cleanup](references/methodology/09-cleanup.md) |
| Runtime access is blocked or an extraction needs an independent verification oracle | [partial runtime evidence](references/methodology/partial-runtime-evidence.md) |

## Source

OMP-native adaptation of the debugging workflow and shared specialist guidance, checked 2026-10-08. Runtime and specialist references retain their operational safeguards; the entry provides an immediate working loop and loads detailed guidance only for the operation that needs it.

Shared-premise diagnosis is adapted from pstack's `principle-attack-the-premise`; see [attribution](../superstack/ATTRIBUTION.md#root-cause-and-fix-integrity) for backward tracing and causal-chain sources.
