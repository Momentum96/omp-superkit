---
name: typescript-best-practices
description: "Review TypeScript models, narrowing, boundaries, call contracts, and tests without relaxing the programming rules."
disable-model-invocation: true
---

# TypeScript best practices

Read the [TypeScript programming rules](skill://programming/references/typescript/README.md) before editing. They own the language rules, tooling, and type gate; this pass highlights where to apply them.

1. **Models and inputs:** Follow [type-system discipline](skill://principle-type-system-discipline) and the [TypeScript modeling examples](skill://programming/references/typescript/data-modeling.md). Compute a type from the schema or existing signature that owns it; for example, use `Parameters`, `ReturnType`, or `Awaited` rather than restating a contract.
2. **Narrowing and calls:** Prefer a discriminant, then `in`, `typeof`, or `instanceof` as appropriate, then a verifying predicate. A predicate must check every claim in its return type. Use `satisfies` when a literal should retain its inferred type. Name related same-typed arguments when callers could swap them, without replacing them with an untyped options bag or wrapping a simple call for ceremony.
3. **Proof and telemetry:** Use the [test authoring gate](skill://programming/references/testing/README.md) and the [logging contract](skill://programming/references/logging.md). Check the actual framework or rendered path when it owns the changed behavior. A parser test must see the boundary reject an invalid ID, not just show that a cast compiles.
