---
name: separate-before-serializing-shared-state
description: "Use before choosing write ownership or adding a mutex or queue when concurrent writers may update the same physical target. Separate independent facts; serialize only a genuinely shared invariant."
disable-model-invocation: true
---

# Separate Before Serializing Shared State

Before choosing a lock, queue, or ownership rule for concurrent writers, follow the [Separate Before Serializing Shared State procedure](../principle-separate-before-serializing-shared-state/SKILL.md).
