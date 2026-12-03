# Superstack attribution

Superstack adapts workflow guidance from [backnotprop/pstack](https://github.com/backnotprop/pstack)
at commit [`c81f1bf680803f9e3f0cade6adb62593f43fb61f`](https://github.com/backnotprop/pstack/tree/c81f1bf680803f9e3f0cade6adb62593f43fb61f).
Copyright (c) 2026 Lauren Tan. The [MIT license at that revision](https://github.com/backnotprop/pstack/blob/c81f1bf680803f9e3f0cade6adb62593f43fb61f/LICENSE)
is reproduced in [LICENSE.md](LICENSE.md).

Source IDs below resolve to `<id>/SKILL.md` in the [pinned skills tree](https://github.com/backnotprop/pstack/tree/c81f1bf680803f9e3f0cade6adb62593f43fb61f/skills).
The playbook files are in the [pinned `poteto-mode/playbooks` directory](https://github.com/backnotprop/pstack/tree/c81f1bf680803f9e3f0cade6adb62593f43fb61f/skills/poteto-mode/playbooks).

| Superkit owner (under `skills/` unless noted) | Adapted guidance |
|---|---|
| `superstack/SKILL.md` and repository template `prompts/superstack.md` | `poteto-mode` and its playbooks, `poteto-help`, `figure-it-out`, `principle-guard-the-context-window`, `principle-never-block-on-the-human`. Required-slice coverage accounting, not dispatch or racing, from `swarm`. |
| `superstack/references/framing.md` | `how`, `why`, `teach`, `in-your-own-words`, `sharpen`, `reframe`. |
| `superstack/references/compare.md` | The comparison portion of `arena`, the Prototype and Eval playbooks, and `principle-exhaust-the-design-space`. |
| `arena/SKILL.md` | `arena` candidate selection, synthesis and final verification, without upstream model settings. |
| `recall/SKILL.md` | `recall` prior-work reconstruction with scoped native archive and shared records. |
| `superstack/references/swarm.md` | [`swarm`](https://github.com/backnotprop/pstack/blob/c81f1bf680803f9e3f0cade6adb62593f43fb61f/skills/swarm/SKILL.md): framing, one fan-out, partitions and races, and one evidence-backed report. OMP supplies dispatch, role and model selection, and lifecycle. |
| `superstack/references/writing.md` | `unslop`, `technical-writing`, `bro`, `ketchup`, and `show-me-your-work` for concise evidence and handoff. |
| `superstack/references/skill-authoring.md` | The Authoring a skill playbook and `automate-me`. |
| `superstack/references/verify-authoring.md` | `create-verification-skill`, `maintain-verification-skill`. |
| `superstack/references/formal-check.md` | `create-formal-verification-skill`, `maintain-formal-verification-skill`, and the checking portion of `statechart`. |
| `superstack/references/pr-verification.md` | The Shipping and Babysit playbooks: contiguous verified stack, current-input proof, and evidence-based review thread triage. |
| `debugging/references/trace-forensics.md` | The Trace forensics playbook: reduce a recorded artifact, follow the diagnostic signal, and bind it to the captured source. |
| `debugging/references/performance-comparison.md`, `review-work/references/change-risk.md` | `benchmark-checklist`, `principle-explain-the-number`, `blast-radius`, `interrogate`. |
| `programming/SKILL.md`, `programming/references/typescript/README.md` | `architect`, `typescript-best-practices`, `principle-foundational-thinking`, `principle-model-the-domain`, `principle-redesign-from-first-principles`. |
| `attack-the-premise/SKILL.md`, `make-operations-idempotent/SKILL.md`, `separate-before-serializing-shared-state/SKILL.md` | The respective `principle-` leaves, read at the affected decision. |
| `correct/SKILL.md` | `correct`, `principle-encode-lessons-in-structure`. |
| `subtract-before-you-add/SKILL.md` | `principle-subtract-before-you-add`, applied before any code change rather than reserved for cleanup. |
| `refactor/SKILL.md`, `remove-ai-slops/SKILL.md` | `no-comments`, `principle-migrate-callers-then-delete-legacy-apis`, `principle-minimize-reader-load`. See also the pinned [build and cleanup guide](https://github.com/backnotprop/pstack/blob/c81f1bf680803f9e3f0cade6adb62593f43fb61f/docs/guide/05-build-and-clean.md). |
| `reflection/SKILL.md` | `reflect` and the separation of durable preference, duplicate guidance and structural correction. |

The guidance is rewritten for OMP's skills, permissions, and workflow ownership. It does not redistribute upstream scripts, agents, model setup, or external service integrations. Existing Superkit skills retain their own attribution and licenses.

[Moonshot](references/moonshot.md) draws on the fixed North Star and evidence-led execution of [Likely7/Moonshot-skill at `a5f6d56`](https://github.com/Likely7/Moonshot-skill/blob/a5f6d5612632a0c44af8dd2509ff695431b5a67d/skills/moonshot/SKILL.md) (Copyright © 2026 Likely7, [MIT](https://github.com/Likely7/Moonshot-skill/blob/a5f6d5612632a0c44af8dd2509ff695431b5a67d/LICENSE)). Superstack does not import its required review rounds, project archive, or checkpoint scheme.

## Root cause and fix integrity

- [Debugging](../debugging/SKILL.md) draws on backward tracing in [Superpowers `systematic-debugging` at `22f0b46`](https://github.com/obra/superpowers/blob/22f0b463e7a5e579904dd6211a520321035526f7/skills/systematic-debugging/root-cause-tracing.md) and the causal-chain gate and ownership rethink in [Compound Engineering `ce-debug` at `fee9894`](https://github.com/EveryInc/compound-engineering-plugin/blob/fee989473c030702c76a8e3e9df69f06cf49fb85/skills/ce-debug/SKILL.md).
- [Programming tests](../programming/references/testing/README.md#check-for-example-only-fixes) draw on input/output relationships in [Predicate `robust-testing` at `4e533f0`](https://github.com/nrdxp/predicate/blob/4e533f0de62ef7dbcd1a2f0eb5dd8b669974c023/skills/robust-testing/SKILL.md) and distinguishing fixture behavior from live configuration in [dzhng `write-tests` at `c363ed3`](https://github.com/dzhng/skills/blob/c363ed386ec75756d6cbd0a3d0d9e8d4427f3a5a/skills/implement/write-tests/SKILL.md).
- [Review work](../review-work/SKILL.md#fix-integrity) draws on the diff-level weakened-check screen in [Addy Osmani's `constraint-driven-development` at `e997ac5`](https://github.com/addyosmani/agent-skills/blob/e997ac5b9a74eab332d5e9793bb38a38c8cfdd74/skills/constraint-driven-development/SKILL.md). These are rewrites of selected methods, not imports of upstream phases, test requirements, or quality-gate scripts.
