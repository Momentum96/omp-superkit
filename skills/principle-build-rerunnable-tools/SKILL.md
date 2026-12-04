---
name: principle-build-rerunnable-tools
description: "For non-trivial edits, migrations, analysis, or checks, deliver the smallest rerunnable tool that does or proves the work."
disable-model-invocation: true
---

# Build rerunnable tools

When the work isn't trivial, build the tool that does it (a codemod, script, generator, or rerunnable check) instead of doing it by hand. The bar is triviality, not repetition. Skip the tool for a couple of obvious edits. Reuse a suitable tool when one already exists.

- Do the first unit by hand, then prove the tool by rerunning it on that unit from the same starting state. Compare the results, then run it again on its own output to check that it is safe to rerun.
- A deterministic tool beats fan-out. When delegation is available and allowed, give delegates the same recipe, verification contract, and scope limits; they should not change those rules mid-run.
- Deliver the tool as a rerunnable artifact with its invocation and the result it proves. Put it in the project or commit it only when that is in scope; otherwise deliver it separately.
- Build the smallest script that does or proves the job, never a framework. Tooling does not expand permission to perform the underlying work.

Source and license: [Superstack attribution](../superstack/ATTRIBUTION.md).
