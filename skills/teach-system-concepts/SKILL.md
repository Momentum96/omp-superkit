---
name: teach-system-concepts
description: "Teach what a system is, how it works, and why it was built that way."
disable-model-invocation: true
---

# Teach system concepts

Explain the work so the reader can use the understanding. Do not change the work. Infer their level and purpose from the conversation rather than quizzing them. Someone about to change a subsystem needs ownership, invariants, and relevant edge cases; a newcomer needs to see the basic mechanism first.

Get oriented in the actual work. Read and apply [how code works](../explain-how-code-works/SKILL.md) to trace the mechanism and [design rationale](../explain-design-rationale/SKILL.md) to establish the rationale. Investigate independently in parallel when permitted; for a small question use only the part that matters. Blend the findings into one account. Keep the strength of the historical evidence intact when you paraphrase it. A plausible tradeoff does not become a recorded reason in the retelling.

1. Give the smallest complete answer first, in a sentence or two. Define the thing in plain words using its usual name, then say what problem it solves here. In a live exchange, stop there when the reader has enough to respond. In a one-shot answer, include the necessary layers without turning them into a lecture.
2. Walk one real input or user action through it. Name the pieces when they become useful. Explain an important design choice in that flow and show a common mistake or edge case if it helps.
3. Use a concrete diff, trace, or small diagram when it explains faster than prose. Use arrows and labels for a flow. Use a sketch or actual capture for a spatial idea. For a diagram with three or more moving pieces, start with the first relationship. Redraw it with one piece or connection added at a time rather than putting everything in a single reference diagram.

Apply [remove AI writing filler](../remove-ai-writing-filler/SKILL.md). Use spoken English without jargon where possible. Name the mechanism instead of using a metaphor. Skip labels like "key insight," scripted pauses, quizzes, and promises about what comes next. Stop when the reader can follow what happens; let them choose more depth. Return the explanation itself, not a report about teaching it.
