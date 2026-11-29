import { strict as assert } from "node:assert";
import { geminiModel, localApiKey, type GoogleTool } from "./code-mode-provider";

type EvalArgs = { readonly language: "js"; readonly title: string; readonly code: string };
type GooglePart = {
  readonly text?: string;
  readonly functionCall?: { readonly name: string; readonly args: EvalArgs };
  readonly functionResponse?: {
    readonly name: string;
    readonly response: { readonly output?: string; readonly error?: string };
  };
};
export type GooglePayload = {
  readonly systemInstruction: { readonly parts: readonly { readonly text: string }[] };
  readonly tools: GoogleTool[];
  readonly contents: readonly { readonly role: string; readonly parts: readonly GooglePart[] }[];
};

export async function readGoogleRequest(request: Request): Promise<GooglePayload> {
  const url = new URL(request.url);
  assert.equal(url.pathname, `/v1beta/models/${geminiModel}:streamGenerateContent`);
  assert.equal(url.search, "?alt=sse");
  assert.equal(request.headers.get("x-goog-api-key"), localApiKey);
  const body = await request.json() as GooglePayload;
  assert(Array.isArray(body.systemInstruction?.parts), "Google must receive native systemInstruction parts");
  assert(Array.isArray(body.tools) && Array.isArray(body.contents), "Google must receive native tools and contents");
  return body;
}

export function googleStream(part: GooglePart): Response {
  const chunk = {
    candidates: [{ index: 0, content: { role: "model", parts: [part] }, finishReason: "STOP" }],
    usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
  };
  return new Response(`data: ${JSON.stringify(chunk)}\n\n`, { headers: { "content-type": "text/event-stream" } });
}

export function checkGoogleReadResult(body: GooglePayload, sentinel: string): void {
  const result = body.contents.at(-1);
  assert.equal(body.contents.at(-2)?.role, "model", "Google must receive the model turn with the Eval call");
  assert.equal(body.contents.at(-2)?.parts[0]?.functionCall?.name, "eval");
  assert.equal(result?.role, "user", "Google must receive the functionResponse as a user turn");
  const response = result?.parts[0]?.functionResponse;
  assert.equal(response?.name, "eval");
  assert.equal(response?.response.error, undefined, "the Eval call must succeed");
  assert(response?.response.output?.includes(sentinel), "Google must receive Eval's actual scratch-file content");
}
