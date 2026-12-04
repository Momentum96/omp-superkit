import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { registerGoalContinuation } from "./goal-continuation";
import { messageText, nativeSkillDetails, nativeSkillInvocation, nativeSkillPrompt, projectText, sameSkillPath, skillInvocationHeader } from "./native-skill";
import { registerContinuationControls } from "./super-control";
import { createSuperstack, superstackPrefix } from "./superstack";

export type SuperSessionEntry = {
  readonly type: string; readonly customType?: string; readonly data?: unknown; readonly mode?: string; readonly message?: unknown;
  readonly timestamp?: string; readonly content?: unknown; readonly details?: unknown; readonly attribution?: string;
  readonly display?: boolean; readonly excludeFromContext?: boolean;
};
export type SuperGoalEvent = {
  readonly goal?: { readonly id?: string; readonly objective?: string; readonly status?: string; readonly createdAt?: number } | null;
};
type NativeModes = { readonly goal: { readonly status: "inactive" | "active" | "paused"; readonly objective?: string } };

export interface SuperContext {
  cwd: string;
  model?: { id: string };
  mode?: string;
  hasPendingMessages?(): boolean;
  getAsyncJobSnapshot?(): { running: readonly unknown[]; delivery: { queued: number; delivering: boolean; pendingJobIds: readonly string[] } } | null;
  runEphemeralTurn?(options: { promptText: string; tools: false; minimizeEffort: boolean; purpose: string }): Promise<{ replyText: string; assistantMessage: { stopReason: string } }>;
  agent: { kind: "main" | "sub" };
  sessionManager: {
    getSessionId(): string;
    getBranch(): readonly SuperSessionEntry[];
    getEntries?(): readonly SuperSessionEntry[];
    ensureOnDisk?(): Promise<void>;
  };
  sessionModes?: {
    getState(): NativeModes;
    set(request: { readonly mode: "goal"; readonly action: "pause" | "resume" }): Promise<
      { readonly ok: true; readonly changed: boolean; readonly state: NativeModes } |
      { readonly ok: false; readonly code: string; readonly message: string }
    >;
  };
  ui: { notify(message: string, level: "warning" | "info"): void };
}
interface InputEvent { text: string; source: "interactive" | "rpc" | "extension" }
interface InputEventResult { text?: string; handled?: boolean }
interface SuperMessage { customType: string; content: string; display: false }
type ContextMessage = Record<string, unknown>;
export type SuperStopEvent = {
  readonly signal: AbortSignal;
  readonly messages: readonly Readonly<ContextMessage>[];
  readonly stop_hook_active: boolean;
};
export interface SuperApi {
  registerCommand(name: string, options: { description: string; handler: (args: string, ctx: SuperContext) => Promise<void> }): void;
  getCommands(): readonly { readonly name: string; readonly source: string; readonly path?: string }[];
  sendUserMessage(content: string): void | Promise<void>;
  registerFlag(name: string, options: { description: string; type: "boolean"; default: boolean }): void;
  getFlag(name: string): boolean | string | undefined;
  appendEntry(customType: string, data: unknown): void;
  on(event: "input", handler: (event: InputEvent, ctx: SuperContext) => InputEventResult | void | Promise<InputEventResult | void>): void;
  on(event: "tool_call", handler: (event: { toolName: string; input: Record<string, unknown> }, ctx: SuperContext) => Promise<{ block: true; reason: string } | undefined>): void;
  on(event: "goal_updated", handler: (event: SuperGoalEvent, ctx: SuperContext) => void): void;
  on(event: "agent_start", handler: (event: unknown, ctx: SuperContext) => void): void;
  on(event: "message_start", handler: (event: { readonly message: Readonly<ContextMessage> }, ctx: SuperContext) => void): void;
  on(event: "session_start" | "session_switch" | "session_branch" | "session_tree" | "session_compact", handler: (event: unknown, ctx: SuperContext) => void): void;
  on(event: "before_agent_start", handler: (event: { prompt: string; reason?: "prompt" | "revive"; systemPrompt: string[] }, ctx: SuperContext) => { systemPrompt: string[]; message?: SuperMessage } | undefined): void;
  on(event: "context", handler: (event: { messages: ContextMessage[] }, ctx: SuperContext) => { messages: ContextMessage[] } | undefined): void;
  on(event: "session_stop", handler: (event: SuperStopEvent, ctx: SuperContext) => { continue: true; additionalContext: string } | undefined): void;
}

// Keep persisted session keys, policy markers and shipped CLI flags stable.
const stateType = "omo-ultrawork:state";
const skillRoot = fileURLToPath(new URL("../../skills/", import.meta.url));
const superCommand = "super";
const decisionRoutes = {
  "attack-the-premise": "After two different fixes or test changes relying on the same premise fail the same check, before choosing another change that relies on it. Repeating a command or hitting unrelated failures does not count.",
  "correct": "Before choosing how to prevent a mistake from recurring when the user asks for prevention or evidence shows the same mistake repeated. A single ordinary correction, without a prevention request, does not count.",
  "make-operations-idempotent": "Before choosing or changing retry, replay, or resume behavior for an operation that can change state. Do not load for pure computations or an unrelated edit to an existing operation.",
  "review-work/references/change-risk.md": "Apply blast-radius before editing a public API, persisted or wire format, or timing/lifecycle contract when safety depends on existing, older, or external consumers. Do not load for an internal edit with no affected boundary.",
  "separate-before-serializing-shared-state": "Before choosing ownership or adding a lock, queue, or other serialization for concurrent writers to the same write target. Do not load for a single writer or already independent write targets.",
} as const;
const decisionSkillTag = "omp-decision-skills";
const decisionWrappers = new Set(["attack-the-premise", "make-operations-idempotent", "separate-before-serializing-shared-state"]);
const literalTaskWorkflows = new Set(["improve-task-prompt", "restate-user-intent", "reframe-with-domain-terms"]);
const skillBodies = new Map<string, string>();
function shippedSkillBody(name: string): string {
  const cached = skillBodies.get(name);
  if (cached !== undefined) return cached;
  const body = readFileSync(join(skillRoot, name, "SKILL.md"), "utf8").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim();
  skillBodies.set(name, body);
  return body;
}
export const superDirective = shippedSkillBody(superCommand).split("<ultrawork-mode>")[1].split("</ultrawork-mode>")[0];
const segmentEnd = String.raw`(?![-_.]?[A-Za-z0-9])`;
// A mode invocation leads the input; mentions inside the task remain ordinary text.
const invocationStart = String.raw`^\s*\/?`;
const invocationEnd = String.raw`(?=[\s:.,!?]|$)`;
const workflowEnd = segmentEnd + String.raw`(?!\.[/\\])` + invocationEnd;
const nativeGoalInvocation = new RegExp(invocationStart + superCommand + segmentEnd + invocationEnd, "i");
const nativeKeyword = /(?<![\p{L}\p{N}_./\\-])(?<!::)(?:ultrathink|orchestrate|workflowz|jevify)(?![\p{L}\p{N}_/\\-])(?!\.[\p{L}\p{N}_-])(?!\()/u;
const superPolicyBlock = /^<(?:om[op]-ulw-policy|omp-ulw-continuation-paused)>/;
type Workflow = { readonly name: string; readonly pattern: RegExp; readonly nativeKeyword?: string };
const workflows: readonly Workflow[] = [
  ...([
    ["super-graph", "workflowz"],
    ["super-plan", "ultrathink"],
    ["super-loop", "orchestrate"],
    ["super-run", "orchestrate"],
    ["super-research", "workflowz"],
  ] as const).map(([name, nativeKeyword]) => ({
    name, nativeKeyword, pattern: new RegExp(invocationStart + name + workflowEnd, "i"),
  })),
  ...["browser", "debugging", "review-work", "eval-integrity", "visual-qa", "visualize", "frontend", "data-scientist", "remove-ai-slops", "reflection", "refactor"].map(name => ({
    name, pattern: new RegExp(invocationStart + name + String.raw`(?=\s|$)`, "i"),
  })),
];

const slashSkill = /^\s*\/skill:([\w-]+)(?=\s|$)\s*/;

/** SUPER ignores quoted code and already-expanded directive/pointer blocks. */
export function visibleSuperText(text: string): string {
  const mask = (value: string) => value.replace(/[^\r\n]/g, "\0");
  if (/\[IMPORTANT:\s*User invoked the "[^"\r\n]+" skill; follow its instructions\./i.test(text) ||
    /^\s*(?:\[(?:[A-Z][A-Z0-9_-]{2,}|[\w.-]+ -> [\w.-]+)\]|[A-Z][\w.-]{0,30} \([^()\s]{1,40}\)(?:, | to )[\w.-]{1,40}:)/.test(text)) {
    return mask(text);
  }
  text = text.replace(/<(om[op]-[a-z0-9-]+-pointer|ultrawork-mode|om[op]-(?:ulw|ultrawork)-reminder)>[\s\S]*?<\/\1>/gi, mask);
  const fences = /^ {0,3}(`{3,}|~{3,})[^\n]*(?:\n|$)/gm;
  for (;;) {
    const opening = fences.exec(text);
    if (!opening) break;
    const closing = new RegExp(`^ {0,3}${opening[1][0]}{${opening[1].length},}[ \\t]*\\r?$`, "gm");
    closing.lastIndex = fences.lastIndex;
    const end = closing.test(text) ? closing.lastIndex : text.length;
    text = text.slice(0, opening.index) + mask(text.slice(opening.index, end)) + text.slice(end);
    fences.lastIndex = end;
  }
  return text.replace(/(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g, mask)
    .replace(/^ {0,3}>[^\n]*/gm, mask)
    .replace(/"[^"\n]*"|\u201C[^\u201D\n]*\u201D/g, mask)
    .replace(/(?<![a-z0-9+.-])[a-z][a-z0-9+.-]*:\/\/[^\s<>"'`]+/gi, mask)
    .replace(/\b(?:do\s+not|don['\u2019]t|dont|never)\s+(?:load|use|run|invoke|start|trigger|arm|enable)\b[^.;:!?\n]*?(?=[.;:!?\n]|\s(?:but|then|instead|however)\b|\s[\u2014\u2013-]\s|$)/gi, mask);
}

/** Preserve workflow identity while excluding expanded skill reference prose. */
export function superRequest(prompt: string): { text: string; workflow?: string; invocationLength: number; literalTask?: true } {
  let text = prompt;
  let workflow: string | undefined;
  let invocationLength = 0;
  const expanded = nativeSkillInvocation(prompt);
  const skill = /^\s*\[IMPORTANT:\s*User invoked the "([^"\r\n]+)" skill;/.exec(prompt);
  if (expanded) {
    text = expanded.args;
    workflow = expanded.name;
  } else if (skill && !skillInvocationHeader.test(prompt)) {
    // Keep intent classification for abbreviated envelopes; they do not deduplicate pointers.
    text = prompt.trimEnd().match(/\r?\n\[Skill directory: [^\r\n]+\]\r?\nResolve relative paths in this skill[^\r\n]*(?:\r?\nUser: ([\s\S]*))?$/)?.[1] ?? "";
    workflow = skill[1];
  } else {
    const command = slashSkill.exec(prompt);
    if (command) {
      text = prompt.slice(command[0].length);
      workflow = command[1];
    } else {
      const visible = visibleSuperText(prompt);
      const stack = superstackPrefix(visible);
      if (stack) {
        workflow = "superstack";
        invocationLength = stack.length;
      } else {
        for (const candidate of workflows) {
          const match = candidate.pattern.exec(visible);
          if (!match) continue;
          workflow = candidate.name;
          invocationLength = match[0].length;
          break;
        }
        if (!workflow) invocationLength = nativeGoalInvocation.exec(visible)?.[0].length ?? 0;
      }
    }
  }
  // In a text transformation, command-like arguments are the material to rewrite.
  if (workflow && literalTaskWorkflows.has(workflow)) return { text, workflow, invocationLength, literalTask: true };
  const remaining = visibleSuperText(text.slice(invocationLength));
  const start = remaining.length - remaining.trimStart().length;
  const keyword = nativeKeyword.exec(remaining.slice(start));
  if (keyword?.index === 0) invocationLength += start + keyword[0].length;
  return { text, workflow, invocationLength };
}

export function registerSuper(pi: SuperApi, stackKeyword?: (text: string, timestamp: unknown) => boolean): void {
  const recoverGoal = registerGoalContinuation(pi);
  pi.registerFlag("omo-ultrawork-disabled", { description: "Disable automatic SUPER mode activation", type: "boolean", default: false });
  pi.registerFlag("omo-ulw-workflows-disabled", { description: "Disable SUPER workflow pointers and Superstack routing", type: "boolean", default: false });
  const stack = createSuperstack(pi, {
    path: join(skillRoot, "superstack", "SKILL.md"),
    body: () => shippedSkillBody("superstack"),
    visible: visibleSuperText,
  }, stackKeyword);
  const preEditSkill = "subtract-before-you-add";
  const preEditPath = join(skillRoot, preEditSkill, "SKILL.md");
  const preEditTag = `omp-${preEditSkill}`;
  pi.on("before_agent_start", event => {
    const blocks = event.systemPrompt.filter(block =>
      !block.startsWith(`<${preEditTag}>`) && !block.startsWith(`<${decisionSkillTag}>`));
    const removed = blocks.length !== event.systemPrompt.length;
    const commands = pi.getCommands();
    const preEditEnabled = commands.some(command =>
      command.source === "skill" && command.name === `skill:${preEditSkill}` && sameSkillPath(command.path, preEditPath));
    if (preEditEnabled) {
      blocks.push(`<${preEditTag}>\n${shippedSkillBody("principle-subtract-before-you-add")}\n</${preEditTag}>`);
    }
    const routes = Object.entries(decisionRoutes).flatMap(([path, condition]) => {
      const [name] = path.split("/", 1);
      return commands.some(command => command.source === "skill" && command.name === `skill:${name}` &&
        sameSkillPath(command.path, join(skillRoot, name, "SKILL.md"))) ? [`- skill://${path}: ${condition}`] : [];
    });
    if (routes.length) {
      blocks.push(`<${decisionSkillTag}>
Check these triggers at the decision itself, not just when classifying the request. Recheck after a failed check, a material correction, changed evidence, or a handoff/resume, before the next affected decision. A resume or a failure notice is not permission to act.
When a trigger matches, use the permitted reader to read the full current procedure before deciding, editing, or delegating that decision. Follow a compatibility entry to the procedure it names. A catalogue description, pointer, previous task's read, or summary does not count. A native skill invocation counts only when it delivers the full procedure for this decision. Read again when the same principle applies to a new decision or material evidence reopens it; reuse the read for an unchanged decision. Do not read unmatched routes. If a required read cannot be made, report the limit before acting on the affected choice; do not route around tool restrictions.
${routes.join("\n")}
In the final user-facing reply or required handoff, put each applied principle's exact ID and the concrete decision it changed or confirmed together, then give the evidence. Follow the route or reference's receipt format. A named test result without a decision does not count, nor does a progress message. Omit unread or unmatched principles. Keep requested output formats and specialist scope; use an existing evidence field when applicable.
</${decisionSkillTag}>`);
    }
    if (removed || preEditEnabled || routes.length) return { systemPrompt: blocks };
  });
  let armed = false;
  let rearmed = false;
  let inputSource: InputEvent["source"] | undefined;
  let commandPending = false;
  let continuationFingerprint: string | undefined;
  let consecutiveContinuations = 0;
  const resetProgress = (fingerprint?: string) => { continuationFingerprint = fingerprint; consecutiveContinuations = 0; };
  const continuation = registerContinuationControls(pi, resetProgress);

  const withNativeKeyword = (text: string, ctx: SuperContext): InputEventResult | undefined => {
    if (ctx.agent.kind !== "main" || pi.getFlag("omo-ulw-workflows-disabled")) return;
    const visible = visibleSuperText(text);
    for (const workflow of workflows) {
      if (!workflow.nativeKeyword) continue;
      const match = workflow.pattern.exec(visible);
      if (!match) continue;
      const end = match[0].length;
      if (!/^(?:\s|$)/.test(visible.slice(end))) return;
      // A user-supplied native word, even quoted or negated, owns selection.
      if (nativeKeyword.test(text.slice(end))) return { text };
      // Put the trigger before arguments so an unclosed fence cannot hide it.
      return { text: `${text.slice(0, end)} ${workflow.nativeKeyword}${text.slice(end)}` };
    }
  };

  for (const event of ["session_start", "session_switch", "session_branch", "session_tree"] as const) pi.on(event, (_payload, ctx) => {
    continuation.restore(ctx, event);
    stack.restore(ctx);
    armed = false;
    rearmed = false;
    inputSource = undefined;
    commandPending = false;
    resetProgress();
    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type === "custom" && entry.customType === stateType && typeof entry.data === "boolean") armed = entry.data;
    }
  });
  pi.on("session_compact", () => { rearmed = armed; });
  pi.on("input", (event, ctx) => {
    if (event.source !== "extension") {
      const stackInput = stack.input(event.text, ctx);
      if (stackInput) {
        if ("text" in stackInput) inputSource = event.source;
        return stackInput;
      }
    }
    inputSource = event.source;
    if (event.source !== "extension") {
      resetProgress();
      continuation.expectGoal(ctx, undefined);
    }
    const connected = event.source === "extension" ? undefined : withNativeKeyword(event.text, ctx);
    if (connected) return connected;
    // Native /goal is a TUI command; RPC text would only persist a fake command.
    if (ctx.agent.kind !== "main" || event.source !== "interactive" || continuation.isStopped(ctx) || continuation.hasNativeGoal(ctx)) return;
    // Route /super before its handler calls sendUserMessage(), which
    // bypasses command expansion and cannot create a native goal.
    const text = event.text.replace(/^(\s*)\/(super)(?=\s|$)/i, "$1$2");
    const visible = visibleSuperText(text);
    if (nativeGoalInvocation.test(visible)) {
      continuation.expectGoal(ctx, text.trim());
      return { text: `/goal ${text}` };
    }
  });
  for (const { name } of [{ name: superCommand }, ...workflows]) {
    // OMP owns /browser for headless/visible mode; keep that builtin intact.
    const primary = name === "browser" ? "web-browser" : name;
    pi.registerCommand(primary, {
      description: name === superCommand ? "Enable SUPER mode" : `Run the ${primary} workflow`,
      handler: async (args, ctx) => {
        commandPending = true;
        resetProgress();
        // Slash expansion is disabled by sendUserMessage(); the input hook
        // above owns the interactive native goal route.
        const text = name === superCommand ? `${name}${args ? ` ${args}` : ""}` : `${name}\n\n${args}`;
        pi.sendUserMessage(withNativeKeyword(text, ctx)?.text ?? text);
      },
    });
  }

  pi.on("context", (event, ctx) => {
    const stackMessages = stack.project(event.messages, ctx);
    const messages = stackMessages ?? event.messages;
    let expanded = false;
    const projected = messages.flatMap(message => {
      const details = nativeSkillDetails(message);
      if (!details || !decisionWrappers.has(details.name)) return [message];
      const { name, path } = details;
      const installed = join(skillRoot, name, "SKILL.md");
      if (!sameSkillPath(path, installed) || !pi.getCommands().some(command =>
        command.source === "skill" && command.name === `skill:${name}` && sameSkillPath(command.path, installed))) return [message];
      const native = nativeSkillInvocation(messageText(message));
      if (native?.name !== name || native.body !== shippedSkillBody(name) ||
        !sameSkillPath(join(native.directory, "SKILL.md"), path)) return [message];
      const procedure = `principle-${name}`;
      expanded = true;
      return projectText(message, nativeSkillPrompt(name, shippedSkillBody(procedure), join(skillRoot, procedure), native.args));
    });
    if (expanded) return { messages: projected };
    return stackMessages ? { messages: stackMessages } : undefined;
  });

  pi.on("before_agent_start", (event, ctx) => {
    continuation.expectGoal(ctx, undefined);
    if (ctx.agent.kind !== "main") {
      inputSource = undefined;
      commandPending = false;
      const blocks = event.systemPrompt.filter(block => !superPolicyBlock.test(block));
      return blocks.length === event.systemPrompt.length ? undefined : { systemPrompt: blocks };
    }
    const request = superRequest(event.prompt);
    let text = request.workflow === "superstack" || request.literalTask ? "" : request.text;
    text = text.replace(/^\s*\/goal\s+/i, "");
    text = visibleSuperText(text);
    // Initial CLI prompts may bypass the input event; child briefs never arm workflows.
    const eligible = commandPending || inputSource !== "extension";
    if (event.reason !== "revive") {
      stack.prepare({
        prompt: event.prompt,
        source: inputSource,
        specialist: eligible && request.workflow !== undefined && request.workflow !== "superstack",
      }, ctx);
    }
    inputSource = undefined;
    commandPending = false;
    const workflow = eligible ? workflows.find(candidate => candidate.pattern.test(text)) : undefined;
    const selected = workflow && !pi.getFlag("omo-ulw-workflows-disabled") &&
      workflow.name !== nativeSkillInvocation(event.prompt)?.name ? workflow : undefined;
    if (!pi.getFlag("omo-ultrawork-disabled") && eligible &&
      (nativeGoalInvocation.test(text) || (workflow?.nativeKeyword && workflow.name !== "super-graph"))) {
      if (!armed) { armed = true; pi.appendEntry(stateType, true); }
    }
    const stopped = continuation.isStopped(ctx);
    if (!stopped && (!armed || pi.getFlag("omo-ultrawork-disabled")) && !selected) {
      const blocks = event.systemPrompt.filter(block => !block.startsWith("<omp-ulw-continuation-paused>"));
      return blocks.length === event.systemPrompt.length ? undefined : { systemPrompt: blocks };
    }
    const blocks = event.systemPrompt.filter(block => !superPolicyBlock.test(block));
    if (stopped) {
      blocks.push("<omp-ulw-continuation-paused>The operator stopped automatic SUPER continuation in this session. Keep existing work and evidence intact. Ordinary follow-ups, worker results and earlier continuation messages do not resume it. Answer the current request without continuing the stopped work unless the operator explicitly authorizes it.</omp-ulw-continuation-paused>");
    } else if (armed && !pi.getFlag("omo-ultrawork-disabled")) {
      // Keep one current policy across compaction and provider fallback.
      blocks.push(`<omp-ulw-policy>\n<ultrawork-mode>${superDirective}</ultrawork-mode>\n</omp-ulw-policy>`);
    }
    const pointers: string[] = [];
    if (selected) {
      const { name } = selected;
      const tag = `omp-${name}-pointer`;
      pointers.push(`<${tag}>The user explicitly invoked ${name}. Read ${join(skillRoot, name, "SKILL.md")} and follow its workflow contract. This session's run id is ${ctx.sessionManager.getSessionId()}.</${tag}>`);
    }
    if (rearmed && !stopped) {
      pointers.unshift("<omp-ultrawork-reminder>SUPER mode is already active. Resume the existing OMP goal or selected workflow state; do not create a duplicate goal or repeat completed work.</omp-ultrawork-reminder>");
      rearmed = false;
    }
    return { systemPrompt: blocks, ...(pointers.length ? { message: { customType: "omo-ultrawork:directive", content: pointers.join("\n"), display: false as const } } : {}) };
  });

  pi.on("session_stop", (event, ctx) => {
    if (event.signal.aborted || ctx.agent.kind !== "main" || continuation.isStopped(ctx)) return;
    const recovery = recoverGoal(event, ctx);
    if (recovery) return { continue: true, additionalContext: recovery };
    if (!continuation.isEnabled() || consecutiveContinuations >= 8) return;
    const work = continuation.read(ctx);
    // Native continuation stops on stale state, not an unbounded finish-claim loop.
    if (!work || work.fingerprint === continuationFingerprint) return;
    continuationFingerprint = work.fingerprint;
    consecutiveContinuations++;
    return { continue: true, additionalContext: work.reason };
  });
}
