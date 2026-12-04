---
name: technical-writing
description: "Write or edit technical docs, RFCs, READMEs, PR descriptions, and commit messages for first-read clarity."
disable-model-invocation: true
---

# Technical writing

Write so a tired engineer understands on the first read. Use the real command, flag, file, or symbol rather than a synonym. Define named patterns when first used. Cut words that do no work. Vary sentence length, but split a sentence that asks the reader to hold two ideas at once.

## Structure: Diátaxis

Choose one mode for the document. Split and link material that needs another mode.

| Mode | The reader needs | What to write |
|---|---|---|
| Tutorial | To learn by doing | Say what they will build. Give steps with a visible result at each one. Keep rationale to a short explanation and a link. |
| How-to | To complete a task | Name the task, assume competence, and give actions. State prerequisites and where commands run. Let the procedure branch when the reader's situation differs. |
| Reference | To look something up | Mirror the thing's structure. List exact facts, inputs, defaults, outputs, and exceptions without advocacy. |
| Explanation | To understand why | Bound the topic. Explain the constraints, history, alternatives, and decisions. Ground opinions in evidence. |

## Sentences: developer style

Address the reader as "you" and use present tense. Name the actor unless unknown or irrelevant. Start procedures with direct commands. Lead with the common case. Put the warning or condition before the step it governs. Don't call steps "easy" or "simple"; show what successful output and relevant failure look like.

Use sentence-case headings, one H1, and no skipped levels. Use numbered lists for sequences. Introduce lists with a complete sentence and keep items parallel. Use code font for literal symbols and commands, bold for UI labels, serial commas, and descriptive link text. Drop buzzwords, filler, and "etc."

## Instructions: Simplified Technical English

Give each sentence one instruction or thought. Aim for about 20 words per instruction and 25 elsewhere. Use imperative verbs in procedures, not passive narration. Keep articles, avoid unneeded `-ing` phrases, and use one term per action. Break a rule if following it makes a sentence harder to understand.

## Syntax: Global English

Put "only" and "not" next to what they modify. Break up noun stacks and give each pronoun one clear antecedent. Keep linking words such as "that" when they remove ambiguity. Repeat articles if needed to show what "and" or "or" joins. Prefer periods to semicolons or dashes. Avoid slashes and optional plurals in prose, and skip idioms, metaphors, and Latin abbreviations.

## Deliver the writing

Apply [remove AI writing filler](../remove-ai-writing-filler/SKILL.md) without changing facts, code, quoted language, or required format. Follow the project's code indentation and terminology. Verify counts, file trees, and examples against the revision they describe. Give the command that regenerates derived counts or trees when the reader will need it.

For a PR description or commit message, use the sentence and clarity rules without forcing a Diátaxis mode. Write a PR as a briefing a reviewer can read in under a minute. Link to logs and metrics rather than pasting them. Product UI copy follows the product's copy rules. Return the draft or scoped edit requested, not a generic style critique unless the user asked for review.
