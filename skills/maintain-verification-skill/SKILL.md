---
name: maintain-verification-skill
description: "Audit a project verification skill and feature map against source and a live pass, keeping only proved guide or harness corrections."
disable-model-invocation: true
---

# Maintain a verification skill

Use this for an existing project verifier with Launch, Drive, and a feature map. Resolve ambiguity about which guide before acting. If none exists, use [Create a verification skill](../create-verification-skill/SKILL.md).

Follow [Maintain the method](../superstack/references/verify-authoring.md#maintain-the-method) for the source and live passes, triage, cleanup, and **clean**, **changed**, or **blocked** verdict. In the report, list the exercised features and entry points, unreachable journeys, and the evidence for each confirmed correction or product defect. Keep temporary run notes out of the change. If publishing is separately authorized, keep proven verifier corrections together in at most one PR.
