---
name: make-operations-idempotent
description: "Use before choosing or changing retry, replay, or resume semantics for a real state-changing operation. Determine what already took effect, apply only what remains, and verify at the real consumer."
disable-model-invocation: true
---

# Make Operations Idempotent

Before adding retry, replay, or resume to a state-changing operation, follow the [Make Operations Idempotent procedure](../principle-make-operations-idempotent/SKILL.md).
