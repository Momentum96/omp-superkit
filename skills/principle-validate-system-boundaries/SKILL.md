---
name: principle-validate-system-boundaries
description: "When wiring validation or adapters, parse external input at the boundary and keep business logic independent of transport and framework types."
disable-model-invocation: true
---

# Validate system boundaries

Validate, narrow types, and handle errors where data crosses a system boundary (CLI args, config files, external APIs, network). Inside, trust the types: don't revalidate guarantees already established by the boundary. Parse raw data into domain types at the boundary, and keep transport and framework types out of the public domain surface. Keep business logic in pure functions with no framework dependencies and let a thin shell perform the effects.

Two tests: Is this check establishing a guarantee the caller's type or validated boundary doesn't already provide? Can this be a pure function the shell just calls? For example, parse raw CLI arguments into domain values once, then pass those values to the logic rather than rechecking raw argument shapes there. Keep required authorization and business-invariant checks at their owners.

Source and license: [Superstack attribution](../superstack/ATTRIBUTION.md).
