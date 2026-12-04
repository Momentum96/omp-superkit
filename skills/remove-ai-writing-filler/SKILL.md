---
name: remove-ai-writing-filler
description: "Remove recognizable AI writing patterns without changing the meaning or intended voice."
disable-model-invocation: true
---

# Remove AI writing filler

Scan the requested prose for these patterns, then rewrite it. Compare the rewrite with the original for lost facts, caveats, and tone. Preserve quotations, citations, exact identifiers, and required output format. In a language other than English, use that language's natural conventions instead of applying English word or punctuation rules mechanically. Return the revised prose, not a list of violations unless asked.

The bracketed numbers are stable rule IDs; gaps are intentional.

- **3.** Remove trailing `-ing` phrases that add no fact, such as "highlighting" or "ensuring."
- **5.** Name the source of an attribution such as "experts believe," or cut it.
- **7.** Replace AI vocabulary: additionally, crucial, delve, enhance, foster, landscape, pivotal, showcase, testament, underscore, vibrant.
- **8.** Say "is" or "has," not "serves as," "stands as," "boasts," or "features" when the longer form adds nothing.
- **9.** Cut "not just X, but Y." State the point.
- **10.** Don't force ideas into threes.
- **11.** Use one name per thing. Repeat it.
- **12.** Use "from X to Y" only when X and Y lie on a real scale.
- **13.** Don't use em dashes, en dashes, hyphens, or parentheses as sentence dashes. Use a period or a comma.
- **14.** Use colons before lists or examples, not as connectors between clauses.
- **15.** Don't bold every proper noun or acronym.
- **16.** Cut bold labels that repeat the line. A bold lead-in can end with a period and add information.
- **17.** Use sentence-case headings.
- **18.** Remove decorative emojis.
- **19.** Use straight quotes in original English prose.
- **20.** Cut chatbot phrases like "I hope this helps!" and "Let me know if..."
- **22.** Cut praise or agreement openers. Answer directly.
- **23.** Remove filler. Write "to" instead of "in order to." Delete "it is important to note that."
- **24.** Use one hedge where needed, not a stack of hedges. Preserve any uncertainty the evidence requires.
- **25.** End on a specific plan or fact, not a generic conclusion.
- **26.** Replace abstract metaphor nouns with the concrete thing: substrate, wedge, vector, nexus, primitive, harness, surface, scaffolding, paradigm, ratchet, north star, flywheel. Keep literal technical terms when they are exact.
- **27.** Name the mechanism or number. Cut a generality that could go unchanged into another project's documentation.
- **28.** Give each sentence one idea. Split a sentence the reader has to reread.
- **29.** Use active voice when the actor is known and matters.
- **30.** Cut the adverb, pick a stronger verb, or give a supported number.
- **31.** Use the plain word, such as "use" instead of "utilize" or "leverage."
- **32.** Prefer literal language to a metaphor, aphorism, personified code, or figurative verb.
- **33.** Write whole sentences with their articles and verbs. Spell out arrows and abbreviations when they substitute for prose.
