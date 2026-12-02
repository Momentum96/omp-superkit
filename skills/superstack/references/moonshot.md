# Execute a Moonshot

Pursue the user's ambitious outcome by doing the authorized work, not by returning a list of ideas or a plan. Keep the goal fixed; let observed results change the method. This playbook does not start a native goal, an unattended run, or a new review workflow. Use the existing owner for execution and evidence.

## Set the bar and start

- Keep the user's target and hard constraints intact, including behavior that must remain and any time, spend or permission boundaries. State what observation at the real consumer would count as success. Reuse a comparable baseline; take one only if it changes how you judge progress or success. Don't lower the bar to fit the first approach. Ask only when success or a consequential tradeoff remains materially ambiguous.
- Trace the current flow to the constraint most likely to keep the goal out of reach. Start with the smallest authorized change that could move the outcome or distinguish plausible approaches. If a defect is in the way, use [debugging](../../debugging/SKILL.md) to find the first wrong state and fix its owner. A probe may be disposable, but an accepted improvement must work through the real path.
- If the result disproves the premise, change the premise or approach, not the target. Consider removing work or redesigning the responsible boundary when the evidence points there. Don't layer retries, fixture-specific branches, hardcoded answers, or suppressed failures over a cause; don't make the check easier in place of making the product better. Keep useful in-scope improvements and undo your own failed experiments only when they interfere with the next approach.

## Explore a higher target alongside the main work

When a higher bar could expose a materially different approach, use the native [`moonshot-task` agent](../../../agents/moonshot-task.md) as a separate lane if advertised and permitted. Use the live `task` schema with `agent: "moonshot-task"`; omit model overrides to use the operator's SLOW role. For experiments that write, give the worker an owned checkout or disjoint write scope under project rules. Continue independent main work while it runs. Don't add a lane for routine improvement or when there is no distinct question; if the agent is unavailable, keep the main workflow and report any requested coverage gap.

Give the explorer the most ambitious meaningful target you can state, the unchanged workload and correctness criteria, the observed baseline and current approaches as context, and the authorized limits. Leave the method open. Its stretch target does not replace the user's acceptance target. Bring back the strongest new mechanism, evidence or prototype; the lead chooses what to adopt and verifies it on the real path.

## Prove what matters, then stop

- Before an extra check, name the decision it can change or the distinct requirement it proves. Use the smallest representative observation. If one run demonstrates the improvement and the relevant preserved behavior, reuse it for both. For a performance target, use [comparable measurement](../../debugging/references/performance-comparison.md) on the same completed work; don't substitute a narrower workload for the requested one.
- Reuse passing evidence whose inputs and relevant paths still hold. After a change, rerun only checks it can invalidate. Don't schedule a second confirmation, a test matrix, a reviewer round, or a report per attempt by default. Honor required checks, and separate an unproved claim from a failed one.
- Stop when the required outcome is proved, a limit or permission boundary is reached, or the evidence leaves no materially different authorized next step. Do not stop at partial progress while a supported next step remains. On handoff, report the observed result against the original bar, which constraints held, and what would unblock further progress. Do not call a partial result complete.

## Routing examples

- `/superstack Moonshot: cut cold start from 40 seconds to 4 on the same workload without losing functionality. Change the approach if needed.` Execute and measure. If it reaches 4 seconds under the agreed conditions and the required behavior holds, stop; don't gather a second proof. If it reaches 12 seconds and evidence points to a different bottleneck, follow it rather than declaring success or rerunning the unchanged check.
- `/superstack What would a 4-second cold start take? Don't edit.` Investigate and answer. `/superstack Fix the crash on cold start.` Use the ordinary bug-fix route. Neither starts a Moonshot.

Source: [attribution](../ATTRIBUTION.md).
