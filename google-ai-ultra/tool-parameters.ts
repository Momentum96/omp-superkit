/** OpenClaw's top-level Google tool parameter aliases, including collision handling. */
import type { Tool } from "@oh-my-pi/pi-ai";
import { arkToWireSchema, isArkSchema } from "@oh-my-pi/pi-ai/utils/schema";
import { isRecord } from "@oh-my-pi/pi-utils";

const PYTHON_KEYWORDS = new Set(
  "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(" "),
);

function toolWireParameters(parameters: Tool["parameters"]): unknown {
  return isArkSchema(parameters) ? arkToWireSchema(parameters) : parameters;
}

function parameterNames(parameters: Tool["parameters"]): Map<string, string> {
  const schema = toolWireParameters(parameters);
  const properties = isRecord(schema) && isRecord(schema.properties) ? schema.properties : {};
  const names = new Map<string, string>();
  for (const name of Object.keys(properties)) {
    if (!PYTHON_KEYWORDS.has(name)) continue;
    let alias = `${name}_`;
    while (Object.hasOwn(properties, alias)) alias += "_";
    names.set(name, alias);
  }
  return names;
}

export function googleToolParameters(parameters: Tool["parameters"]): unknown {
  const schema = toolWireParameters(parameters);
  const names = parameterNames(parameters);
  if (names.size === 0 || !isRecord(schema)) return schema;
  const properties = isRecord(schema.properties) ? schema.properties : {};
  return {
    ...schema,
    properties: Object.fromEntries(Object.entries(properties).map(([name, value]) => [names.get(name) ?? name, value])),
    ...(Array.isArray(schema.required) ? {
      required: schema.required.map(name => typeof name === "string" ? names.get(name) ?? name : name),
    } : {}),
    ...(Array.isArray(schema.propertyOrdering) ? {
      propertyOrdering: schema.propertyOrdering.map(name => typeof name === "string" ? names.get(name) ?? name : name),
    } : {}),
  };
}

export function mapGoogleToolArguments(
  tools: readonly Tool[] | undefined,
  toolName: string,
  args: Record<string, unknown>,
  direction: "encode" | "decode",
): Record<string, unknown> {
  const tool = tools?.find(candidate => candidate.name === toolName);
  if (!tool) return args;
  const names = parameterNames(tool.parameters);
  if (names.size === 0) return args;
  const mapping = direction === "encode" ? names : new Map([...names].map(([name, alias]) => [alias, name]));
  return Object.fromEntries(Object.entries(args).map(([name, value]) => [mapping.get(name) ?? name, value]));
}
