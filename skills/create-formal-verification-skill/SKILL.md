---
name: create-formal-verification-skill
description: "Author a project-local skill that checks a consequential invariant with a reproducible formal tool and a negative control."
disable-model-invocation: true
---

# Create a formal verification skill

Leave a reusable method another agent can run on a change, not just a proof transcript. A one-off property check does not authorize writing a skill.

1. Follow [Check one property](../superstack/references/formal-check.md#check-one-property) to select the claim and engine, prove the code-to-model correspondence, and establish the negative and unchanged cases.
2. Follow [Leave or maintain a reusable method](../superstack/references/formal-check.md#leave-or-maintain-a-reusable-method) to write and exercise the skill. Include the exact reproducible invocation and interpretation of success, relevant violation, and run failure. For TLA+ results and optional Lean diagrams, link the generated skill to [Check and diagram formal models](../check-and-diagram-formal-models/SKILL.md) for interpretation; don't copy the reporter's version-specific commands into the generated skill.

Hand off the skill and the shared formal evidence report, or an editable draft with the exact blocker. Point to [Maintain a formal verification skill](../maintain-formal-verification-skill/SKILL.md) for subsequent drift.
