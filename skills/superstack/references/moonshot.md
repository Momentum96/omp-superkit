# Execute a Moonshot

Pursue the user's ambitious outcome by doing the authorized work, not by returning a list of ideas or a plan. Keep the goal fixed; let observed results change the method. This playbook does not start a native goal, an unattended run, or a new review workflow. Use the existing owner for execution and evidence.

## Set the bar and start

- Keep the user's target and hard constraints intact, including behavior that must remain and any time, spend or permission boundaries. State what observation at the real consumer would count as success. Reuse a comparable baseline; take one only if it changes how you judge progress or success. Don't lower the bar to fit the first approach. Ask only when success or a consequential tradeoff remains materially ambiguous.
- Trace the current flow to the constraint most likely to keep the goal out of reach. Start with the smallest authorized change that could move the outcome or distinguish plausible approaches. If a defect is in the way, use [debugging](../../debugging/SKILL.md) to find the first wrong state and fix its owner. A probe may be disposable, but an accepted improvement must work through the real path.
- If the result disproves the premise, change the premise or approach, not the target. Consider removing work or redesigning the responsible boundary when the evidence points there. Don't layer retries, fixture-specific branches, hardcoded answers, or suppressed failures over a cause; don't make the check easier in place of making the product better. Keep useful in-scope improvements and undo your own failed experiments only when they interfere with the next approach.

## Prove what matters, then stop

- Before an extra check, name the decision it can change or the distinct requirement it proves. Use the smallest representative observation. If one run demonstrates the improvement and the relevant preserved behavior, reuse it for both. For a performance target, use [comparable measurement](../../debugging/references/performance-comparison.md) on the same completed work; don't substitute a narrower workload for the requested one.
- Reuse passing evidence whose inputs and relevant paths still hold. After a change, rerun only checks it can invalidate. Don't schedule a second confirmation, a test matrix, a reviewer round, or a report per attempt by default. Honor required checks, and separate an unproved claim from a failed one.
- Stop when the required outcome is proved, a limit or permission boundary is reached, or the evidence leaves no materially different authorized next step. Do not stop at partial progress while a supported next step remains. On handoff, report the observed result against the original bar, which constraints held, and what would unblock further progress. Do not call a partial result complete.

## Routing examples

- `/superstack Moonshot: cut cold start from 40 seconds to 4 on the same workload without losing functionality. Change the approach if needed.` Execute and measure. If it reaches 4 seconds under the agreed conditions and the required behavior holds, stop; don't gather a second proof. If it reaches 12 seconds and evidence points to a different bottleneck, follow it rather than declaring success or rerunning the unchanged check.
- `/superstack What would a 4-second cold start take? Don't edit.` Investigate and answer. `/superstack Fix the crash on cold start.` Use the ordinary bug-fix route. Neither starts a Moonshot.

Source: [attribution](../ATTRIBUTION.md).
