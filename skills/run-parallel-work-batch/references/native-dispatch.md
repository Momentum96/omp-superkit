# Parallel work batch: frame, fan out, collect, report

Use a finite parallel batch to cover distinct scopes, race independent attempts, or do both, then return one report. The parent owns the four phases below; track them in the available task tracker. This reference uses OMP's existing `task`; it creates no additional command, goal, persistent graph or worker runtime. Keep a small coherent task together. Use explicit [SUPER Graph](../../super-graph/SKILL.md) for a durable dependency graph, [SUPER Research](../../super-research/SKILL.md) for explicit deep research, and [review-work](../../review-work/SKILL.md) for a completed-work gate. Preserve any explicitly selected workflow and user-ordered steps.

## 1. Frame

- Name what must be true when done and whether the deliverable is a report, candidate artifacts or an authorized change. Choose **partition** (one worker per useful independent slice), **race** (independent attempts on the same input), or **mixed** (distinct slices with a race inside one or more). Cover every required slice; don't pad the batch to a quota or split tightly coupled work.
- For a race, read [comparison](../../superstack/references/compare.md) and fix the common input, relevant conditions, acceptance and tie/missing-output rules before dispatch. Choose **first pass** (first candidate observed to meet the bar), **rank all** (compare all valid results in order of quality), or **best-of** (choose the strongest valid result). In a mixed run, state the rule for each race group. Give candidates the same brief and equivalent inputs and constraints except for the variable under test. Keep them independent and preserve blinding when the comparison calls for it.
- Bind the brief to the exact checked input: full SHA or base/head pair, plus a digest or immutable snapshot of relevant staged, unstaged and untracked content when dirty. For measurements specify the actual method, workload, sample count, order and conditions. Give each writer separate owned paths or permitted isolated outputs; if candidates need the same writable path, use approved isolation or don't run them concurrently.

## 2. Fan out

- Use one native `task` call with all independently ready `tasks[]` items when the live host advertises the batch. The host owns admission, actual concurrency, blocking and async completion. Put the baseline and common requirements in `context`. Give each item a self-contained English brief with target, allowed actions, method or open decision, acceptance, and what evidence to return; set `solutionSpace` to the actual uncertainty, not the amount of work. Tell editing workers to skip parent-owned mid-flight verification, and don't delegate nested dispatch. Start work that depends on a finding only after verifying that finding; don't split the rest into artificial waves.
- Use the most specific compatible advertised role. `scout` maps unfamiliar paths read-only and hands back anchors and unknowns; it does not run shell checks or edit. `sonic` handles fixed collection or deterministic edits when allowed, with exact steps and a stop rule on mismatch. For diagnosis, design or implementation judgment, omit `agent` when the advertised default is the general-purpose `task` worker. Use `reviewer` for applicable diff review and `security-reviewer` for repository vulnerability review; no scout or sonic substitutes for a required specialist. Choose by the work, not by a fixed mix or a mandatory cheap first pass.
- Use native role/model resolution by default. Use a named model only when requested or required for the declared comparison and the live host advertises and permits that exact selection. An omitted model uses native resolution; it does not promise parent-model inheritance. If a required model or role is unavailable, report the gap rather than substituting for a required arm or bypassing a denial. On a single-item host use only its advertised dispatch contract; if you do the work serially, state that it was not a parallel run. Do not import Cursor cloud parameters, branch transfer or pstack model settings.
- Request the input identity, method actually used, evidence anchors and a concise `PASS`, `ISSUES` or `BLOCKED` assessment. For `ISSUES`, return all substantiated findings in scope. Preserve any native specialist result format and map it in the parent report instead of replacing it. A launch ID is not a result; follow native completion events or wait when blocked, never poll.

## 3. Aggregate

- Inspect each terminal result and the relevant artifacts. Match evidence to the actual input, method and requested scope; reconcile every required slice even when another worker found the same problem. Mark indeterminate, missing, stale or blocked work as a gap, not a pass. Continue collecting unaffected results if a worker drops out. When only evidence is missing, at most one focused recheck may recover that slice on the same input if already authorized and safe; don't auto-replay a worker, repeat a denied action, or retry an uncertain write.
- Apply the predeclared race rule to eligible evidence, not launch IDs or unchecked claims. For first pass, if the host only returns a final collection and you cannot establish the relevant order, don't claim a timed winner. Apply the stated tie and missing-output rules; report a tie, no valid candidate or inconclusive comparison when warranted. A losing candidate's issue is not a defect in the selected candidate or the product.
- The parent resolves conflicts on the current input, integrates only if authorized, and runs the narrow final check at the real consumer when needed. A candidate or worker report doesn't replace that check or a required independent review.

## 4. Report

Return one report: outcome; a compact table by slice or race group with status and evidence; material issues and missing coverage; and each race's rule and outcome. Separate worker findings from what the parent verified. Name any required check that did not run and why. Stop at the report or authorized artifact; do not adopt a winner, commit, publish, or start another workflow unless separately in scope.

## Examples

**Partition:** “Check each package against the same manifest rule and give me one report.” The following Eval JavaScript builds one native batch for twelve independent synthetic packages. The pinned input is the hash of the complete ordered fixture; each worker gets just its own rows. The example assumes `tasks[]` and `sonic` are advertised and that the dispatch is authorized. There are no files to write.

```js
const packages = Array.from({ length: 12 }, (_, i) => ({
  name: `Package${String(i + 1).padStart(2, "0")}`,
  entries: i === 8 ? ["src/index.ts"] : ["README.md", "src/index.ts"],
}));
const sha = new Bun.CryptoHasher("sha256").update(JSON.stringify(packages)).digest("hex");
const args = {
  context: `Pinned fixture SHA-256: ${sha}. Read only. Each package must list README.md and src/index.ts. Check exact filename membership; return the fixture SHA, method, observed entries, and PASS or ISSUES. No edits, shell commands or further dispatch.`,
  tasks: packages.map(({ name, entries }) => ({
    name,
    agent: "sonic",
    task: `# Target\n${name} only.\n# Change\nCheck exact membership in ${JSON.stringify(entries)}.\n# Acceptance\nList missing required names and classify this package using the shared rule.`,
    solutionSpace: "Fixed filename membership check",
  })),
};
await tool.task(args);
```

Expected with all twelve valid receipts: eleven passes and one issue (`Package09` is missing `README.md`). If `Package09` instead returns a stale SHA, report eleven passes and one unverified slice, not a verified issue or a complete pass.

**Mixed:** “Check the three independent inventory sections, and have two workers independently propose a title for the same supplied note. Pick the best title by accuracy, then brevity; report everything together.” Send three check slices and two comparable candidate briefs in one batch. Score the title candidates by the agreed comparison rule without treating them as two inventory slices. Do not turn one lookup, serial edits to one file, or a requested resumable graph into a Swarm.

Source and license: [Superstack attribution](../../superstack/ATTRIBUTION.md).
