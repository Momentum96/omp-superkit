---
name: create-verification-skill
description: "Author and prove a project-local skill that drives the real app and leaves a maintainable feature map."
disable-model-invocation: true
---

# Create a verification skill

Generate `verify-<app>/SKILL.md` and a feature map in the repository's authorized skill location, or at the requested draft location. A one-off “verify this feature” does not call for authoring. Read [Create the method](../superstack/references/verify-authoring.md#create-the-method) and follow it from repository discovery through the first real walkthrough.

## Format the feature map

Write `features/README.md` and one entry per identified feature, starting with the top three to five when available. Discover features from actual routes, commands, menus or project docs. Index the entries and document shared preconditions and evidence conventions. Each entry starts with the user-visible behavior and its observable completion and uses these headings: `Sub-features`, `How to get to it (user POV)`, `Driving it with <harness>`, and `Gotchas`.

List real entry points and record which were exercised; verifying one does not verify the others. If fixtures lack an entitlement or data needed for an entry, report that unmet prerequisite in the result and `Gotchas`, not a weaker success path. See the [illustrative feature map](references/feature-map-example/README.md).

Deliver the skill, coverage and retained evidence, or an editable draft with the exact blocker as defined in the shared method. Point to [Maintain a verification skill](../maintain-verification-skill/SKILL.md) for subsequent upkeep; suggest a cadence only if asked.
