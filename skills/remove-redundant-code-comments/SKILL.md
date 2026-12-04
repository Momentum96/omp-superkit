---
name: remove-redundant-code-comments
description: "Review a scoped diff for removable comments and the code problems they explain; verify keeps and fix accepted root causes."
disable-model-invocation: true
---

# Remove redundant code comments

This is a comment-first review with a second pass on code that needs the comment to make sense. It is not [remove-ai-slops](skill://remove-ai-slops), which covers broader behavior-preserving cleanup and can keep useful explanations of intentional code.

1. **Fix the scope.** Use the caller's files or diff. Otherwise determine the actual base and review the current change against it, including relevant working-tree edits. Do not sweep unchanged files or undo someone else's edits.
2. **Get a fresh review.** Give an appropriate native review worker the scope and the [comment reviewer brief](references/comment-sicko.md). Request exact proposed removals and problem symbols, not application edits. Accept a comment-only patch from a worker only in a permitted owned scratch output. When delegation is unavailable, run the same review as a separate pass yourself.
3. **Audit the findings.** Read the affected lines, trace `IMPORTANT` or `do not remove` claims to their actual callers, and check in-scope lint and TypeScript suppressions even if the reviewer missed them. Reject scope escapes, application edits from the reviewer, incorrect `MUST KILL` flags, and removals covered by a proven exception. Internal surprises still need a code fix, not a restored explanation. Leave an unresolved external rule marked `REVIEW` rather than guessing. Request one focused rerun of a rejected review when it can resolve a specific evidentiary error. If it still fails, use only substantiated findings and report the gap.
4. **Apply accepted deletions and fix the code they exposed.** Remove dead paths or needless parameters, use the real API, or change the name or type that made intentional behavior obscure. If any findings require a new shape, run [Design code architecture](skill://design-code-architecture) once for the set and stop at the sketch before implementing. Apply the smallest authorized root fix; do not widen scope or add symptom guards. Keep a required constraint until its replacement is verified. If removing a correctness suppression reveals an out-of-scope defect, report it as open rather than leaving a failing change or weakening the rule.
5. **Offer executable constraints.** For a genuine in-scope `do not remove` or `do not change wording` rule, show the cheapest type, runtime check, test, or lint at its owner. Obtain the material decision before introducing that enforcement, with explicit prior authorization for an unattended run. If approved, prove the rule catches a real violation and still accepts a valid case, then delete the redundant comment. If not approved, leave genuine constraints intact and report them as unenforced; an unsupported warning can be removed on its own evidence.

Report deletions, restored or protected comments, unresolved `REVIEW` items, reruns, any design sketch, fixes and verification, offered or applied encodings, and other open work.
