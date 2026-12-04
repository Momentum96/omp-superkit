import type { SuperApi, SuperContext, SuperStopEvent } from "./super";

type Message = Readonly<Record<string, unknown>>;

const recovery = `The native goal is still active. The last automatic turn returned without new tool activity.
Use the current goal and latest user instructions to choose and execute the next authorized unfinished step now. A partial-result recap is not a next step. Skip a blocked item only when the user's scope and actual dependencies allow it. Do not repeat the same reads or checks just to keep the loop alive. If all remaining authorized work is blocked, explain the concrete external prerequisite; do not claim completion.`;

function continuationKind(message: Message): "native" | "recovery" | undefined {
  if (message.role !== "custom" || message.attribution !== "agent" || message.display !== false) return;
  if (message.customType === "goal-continuation") return "native";
  if (message.customType === "session-stop-continuation" && message.content === recovery) return "recovery";
}

function toolActivity(messages: readonly Message[]): readonly unknown[] {
  const activity: unknown[] = [];
  for (const message of messages) {
    if (message.role === "assistant" && Array.isArray(message.content)) {
      const content: readonly unknown[] = message.content;
      for (const block of content) {
        if (typeof block === "object" && block !== null && "type" in block && block.type === "toolCall" &&
          "name" in block && "arguments" in block) activity.push(["call", block.name, block.arguments]);
      }
    } else if (message.role === "toolResult") {
      activity.push(["result", message.toolName, message.content, message.isError === true]);
    }
  }
  return activity;
}

// Recover at OMP's stop hook, before its native no-progress check can leave an active goal idle.
export function registerGoalContinuation(pi: SuperApi) {
  let submitted: { readonly session: string; readonly timestamp: number; readonly kind: "native" | "recovery" } | undefined;
  let previous: { readonly session: string; readonly objective: string; readonly activity: readonly unknown[] } | undefined;
  const clear = () => { submitted = undefined; previous = undefined; };
  for (const event of ["session_start", "session_switch", "session_branch", "session_tree"] as const) pi.on(event, clear);
  pi.on("agent_start", () => { submitted = undefined; });
  pi.on("message_start", ({ message }, ctx) => {
    if (ctx.agent.kind !== "main") return;
    if (message.role === "user" && message.synthetic !== true && message.attribution !== "agent") {
      clear();
    } else {
      const kind = continuationKind(message);
      if (kind && typeof message.timestamp === "number") {
        submitted = { session: ctx.sessionManager.getSessionId(), timestamp: message.timestamp, kind };
      }
    }
  });
  pi.on("goal_updated", ({ goal }) => { if (goal?.status !== "active") clear(); });
  return ({ messages, stop_hook_active }: SuperStopEvent, ctx: SuperContext): string | undefined => {
    const admission = submitted;
    submitted = undefined;
    const session = ctx.sessionManager.getSessionId();
    const goal = ctx.sessionModes?.getState().goal;
    if (!admission || admission.session !== session || goal?.status !== "active" ||
      typeof goal.objective !== "string" || ctx.hasPendingMessages?.()) {
      previous = undefined;
      return;
    }

    // The extension event can include earlier turns. Look only after the
    // native input admitted in this run, not at tool history or reply prose.
    const start = messages.findLastIndex(message => message.timestamp === admission.timestamp && continuationKind(message) === admission.kind);
    if (start < 0) return;
    const turn = messages.slice(start + 1);
    if (turn.findLast(message => message.role === "assistant")?.stopReason !== "stop") return;
    const activity = toolActivity(turn);
    const repeated = previous?.session === session && previous.objective === goal.objective &&
      Bun.deepEquals(previous.activity, activity);
    previous = { session, objective: goal.objective, activity };
    // A recovery that does real work hands back to native scheduling. Never
    // start another recovery for the same no-progress run.
    if (admission.kind === "native" && !stop_hook_active && (activity.length === 0 || repeated)) return recovery;
  };
}
