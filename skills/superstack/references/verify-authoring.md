# Author or maintain a live verification method

“Verify this CLI” asks for a one-off run on the current behavior. Use the appropriate real-surface tools, or `skill://review-work` for an explicit completed-work gate; do not create or revise a skill. Use this reference only when asked to create or maintain a reusable project verification skill or guide. Formal properties belong to [formal checks](formal-check.md).

## Create the method

1. Discover the primary user surface and note the others. Read the project's documented launch path, build and runtime configuration, and actual entry points. Recover prerequisites, readiness signals, data/auth setup, and what proof the surface exposes.

   Determine whether two runs can coexist with separate ports, profiles and data; if they cannot, prohibit a second drive on the shared instance in the guide. Reuse an existing harness when it reaches the surface; otherwise select the applicable native browser, terminal/PTY, desktop, HTTP or API route. Don't drive someone else's session or use a live service where a safe isolated one is required.

   Establish that the documented baseline starts and reaches readiness before writing launch steps. Report a broken baseline rather than teaching around it. If authorized, create and clean up clearly marked scratch scaffolding only for an unrelated missing prerequisite that does not change the behavior being verified.
2. Use [the skill drafting contract](skill-authoring.md#draft-and-validate) for frontmatter and references. Name the app, surface and trigger in the description. Write only to the authorized project skill location or requested draft path; reuse the project's established location if the host supports it. If the location or run permission is unavailable, return an editable proposal, the exact blocker, and what remains unverified.
3. Document the method with exact commands and stable selectors:
   - **Launch:** start from empty, isolated state, including required migrations and seed data. For a short-lived CLI or TUI, build or prepare once if needed, then start each drive in its own isolated session.
   - **Doctor:** a read-only check for the intended build, instance ownership and usable prerequisites, not just a responding port.
   - **Drive:** exercise the real user path, not internal setters, mocks or test-only endpoints.
   - **Evidence:** capture the action and resulting state (including relevant side effects), build or revision, expected and observed results, and limits. Observe which writes, network effects or other changes an approved dry run actually skips. Keep sensitive values out of retained records.
   - **Cleanup:** after success or failure, stop only instances the run owns, never by process name. Clean their scratch state and preserve evidence at the named location outside that state.
   - **Helpers:** make each shipped helper executable and document its exact invocation.
4. Give the next executor a small feature map, starting with requested or primary journeys. For each, name the user entry point, prerequisites, commands or selectors, expected result, and known traps. Reuse the existing map structure when present.
5. Follow the written method from empty state once on the real surface: launch, run Doctor, drive one mapped feature, capture evidence, and clean up. Correct failed guide steps and follow the guide's cleanup after every attempt. After cleanup, confirm the named evidence is still accessible. For a stand-in run, list every setup step the stand-in performed that the target will not, and leave those steps and any other real-target gaps unverified. If the required real run cannot finish or evidence is missing after teardown, report a draft and the blocker, not a completed method.

## Maintain the method

1. Match the index to its feature files and correct missing, extra, duplicate or dead entries. Run a read-only source pass for every feature file: use one independent worker per file when native delegation and capacity allow; otherwise keep the same per-file receipts in a sequential pass. Readers don't edit or drive. Each returns the feature summary, source entry points, likely drift with citations (or none), and one live recipe.
2. Reconcile every receipt before driving. Spot-check cited drift, merge overlapping recipes into as few app states as practical, and look through recent churn for missing user-facing features. Require a concrete source path before calling a feature missing.
3. One coordinator drives the journeys in sequence, following the guide's Launch model: one owned running instance for a UI or server, or fresh isolated sessions for a short-lived CLI. Run each feature once even if the source looks unchanged. Run Doctor before the first drive, on each new instance, and after a failed or surprising drive. Return to known state before continuing; reset or relaunch an owned instance if Doctor cannot see the problem. Correct a proved Doctor instruction error and retry once, restarting only what the fix invalidated. Record the attempted route and concrete missing prerequisite for unreachable features. They are not live coverage; a missing prerequisite in the guide is drift.
4. Triage discrepancies and run corrected steps live before delivery. Clean up what each failed drive started even if its instance is stuck, has exited, or is shared; remove only owned residue, never another user's instance. Confirm captured evidence at its named location after each cleanup, including final teardown after the last re-proof.

- **Guide drift:** the current, intended behavior works, but an instruction or expected result is stale. Update the guide from the observed behavior and its supporting contract, not just from a new error message.
- **Harness gap:** the feature works through the supported user path, but the harness cannot drive or observe it. Correct the owned harness and prove the corrected path. Apply the same executable-helper and documented-invocation rule as for authoring.
- **Product defect:** the actual user path violates the intended contract. Report the failing path, expected and observed behavior, and retained evidence. Do not rewrite the guide to treat the failure as success or change product code.

Report **clean** when all in-scope journeys were checked in source and live and no method corrections are needed; leave the tree unchanged. Report **changed** when authorized guide, map, or harness corrections were made and proved, naming the changed paths and evidence. Report **blocked** when required coverage, proof, or a safe authorized edit could not be completed; give the exact blocker, completed coverage, and any confirmed findings without claiming the rest passed. A product failure can block a journey without showing that the guide is stale.

Re-read each changed file before handoff. Keep changes to authorized verification files and run notes in scratch. No dependency installs, managed skill changes, product fixes, or PRs as part of this procedure.

See [attribution](../ATTRIBUTION.md) for source workflows.
