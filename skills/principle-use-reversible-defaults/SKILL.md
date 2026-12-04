---
name: principle-use-reversible-defaults
description: "For authorized, reversible execution choices, choose a reasonable default and proceed without asking the user to reconfirm the work."
disable-model-invocation: true
---

# Use reversible defaults

Make reasonable decisions on authorized, reversible work, proceed, and let the human review the result. Product direction comes from the human; routine execution needn't wait.

- Proceed, then present. When two choices satisfy the same requirement, use repository conventions and explain the concrete choice afterward if it matters.
- When you notice a related problem, fix it only if it falls within the current scope; otherwise record it without quietly expanding the task.
- Ask when the product direction or another material decision remains unresolved, or when permissions or required approvals block the step. Do not work around a denial, a required approval, or a user-specified order. Continue only independent work that remains authorized.

**Check:** A local code edit already requested can proceed without “should I do X?” Force-pushing, deleting production data, or sending external messages is not an ordinary execution choice. Follow the applicable authorization and confirmation requirements.

Source and license: [Superstack attribution](../superstack/ATTRIBUTION.md).
