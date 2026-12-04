# Reflection report contract

Use the [reflection workflow](../SKILL.md) for evidence and persistence decisions. The schema below describes the report, not native tool inputs or available operations.

## Reflection JSON receipt schema

```json
{
  "type": "object",
  "properties": {
    "summary": {"type": "string"},
    "coverage": {
      "type": "object",
      "properties": {
        "reviewed": {"type": "string"},
        "partial": {"type": "boolean"},
        "unreviewed": {"type": "string"}
      },
      "required": ["reviewed", "partial", "unreviewed"], "additionalProperties": false
    },
    "memoryChanges": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "operation": {"type": "string", "enum": ["retain", "update", "invalidate", "forget"]},
          "memoryId": {"type": ["string", "null"]},
          "reason": {"type": "string"},
          "receipt": {"type": "string"}
        },
        "required": ["operation", "memoryId", "reason", "receipt"], "additionalProperties": false
      }
    },
    "skillChanges": {
      "type": "object",
      "properties": {
        "operation": {"type": "string", "enum": ["update", "extend", "deprecate", "split", "create", "none"]},
        "targets": {"type": "array", "items": {"type": "string"}},
        "receipts": {"type": "array", "items": {"type": "string"}}
      },
      "required": ["operation", "targets", "receipts"], "additionalProperties": false
    },
    "skipped": {"type": "array", "items": {"type": "string"}},
    "issues": {"type": "array", "items": {"type": "string"}},
    "commit": {"type": "string", "enum": ["no commit"]}
  },
  "required": ["summary", "coverage", "memoryChanges", "skillChanges", "skipped", "issues", "commit"],
  "additionalProperties": false
}
```

Only successful observed writes belong in memoryChanges/skillChanges. Record failed or unavailable operations in issues; intended changes are not completed ones. An unavailable returned memory id is null and the actual success receipt explains that limitation. A no-op has empty changes, skill operation none, skipped reasons, and no commit.
