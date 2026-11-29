import { visibleSuperText } from "./super";
import type { SuperApi } from "./super";
import { superstackPrefix } from "./superstack";

// The interactive SUPER handler forwards its objective through OMP's native /goal route.
function objective(text: string): string {
  return text.trim().replace(/^\/goal\s+/i, "").replace(/^\/(?=super(?:\s|$))/i, "");
}

export function registerSuperstackKeyword(pi: SuperApi): (text: string, timestamp: unknown) => boolean {
  let matches: ((text: string) => boolean) | undefined;
  let active: { readonly text: string; readonly timestamp: unknown } | undefined;
  let initial = true;
  const submitted = new Set<string>();
  const reset = () => {
    submitted.clear();
    active = undefined;
  };
  const record = (text: string) => {
    const input = objective(text);
    if (!superstackPrefix(text) && matches?.(input)) submitted.add(input);
  };

  pi.on("session_start", async (_event, ctx) => {
    reset();
    if (ctx.agent.kind !== "main") return;
    const [{ containsMagicKeyword }, { lookup }, { findScopedSettings }] = await Promise.all([
      import("@oh-my-pi/pi-coding-agent/session/magic-keywords"),
      import("@oh-my-pi/pi-coding-agent/config/registry"),
      import("@oh-my-pi/pi-coding-agent/config/settings"),
    ]);
    const scope = findScopedSettings(ctx.cwd);
    const enabled = lookup("magicKeywords.enabled");
    if (scope && enabled) {
      matches = text => enabled.get(scope) === true &&
        containsMagicKeyword(visibleSuperText(text).replace(/(?<!\w)'[^'\r\n]+'(?!\w)/g, " "), "superstack");
    }
  });
  for (const event of ["session_switch", "session_branch", "session_tree"] as const) pi.on(event, reset);
  pi.on("input", (event, ctx) => {
    if (ctx.agent.kind === "main" && event.source !== "extension") record(event.text);
  });
  pi.on("before_agent_start", (event, ctx) => {
    if (!initial || ctx.agent.kind !== "main" || event.reason === "revive") return;
    initial = false;
    // An initial positional CLI prompt can bypass input hooks. Match argv, not revived history.
    if ((ctx.mode === "print" || ctx.mode === "json" || ctx.mode === "tui") &&
      process.argv.slice(2).includes(event.prompt)) record(event.prompt);
  });
  pi.on("session_stop", (event, ctx) => {
    active = undefined;
    if (event.signal.aborted) submitted.clear();
    else if (!ctx.hasPendingMessages?.()) {
      // OMP schedules a newly created native goal outside its normal message queue.
      const native = ctx.sessionModes?.getState().goal;
      const goalInput = native?.status === "active" && native.objective ? objective(native.objective) : undefined;
      for (const input of submitted) if (input !== goalInput) submitted.delete(input);
    }
    return undefined;
  });

  return (text, timestamp) => {
    const input = objective(text);
    if (submitted.delete(input) && matches?.(input)) active = { text, timestamp };
    return active?.text === text && active.timestamp === timestamp;
  };
}
