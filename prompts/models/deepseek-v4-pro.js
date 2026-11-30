// SPDX-License-Identifier: MIT

import { buildDeepseekV4Tuning } from "./deepseek-v4.js";
import { buildDynamicSystemPrompt } from "./shared-prompt.js";

const PRO_INTRO = "Decide routine classification, file edits, and lookups directly. Reserve full reasoning depth for hard design and debugging work.";
export function buildDeepseekV4ProPrompt(options) {
  return buildDynamicSystemPrompt({
    ...options,
    tuningSection: buildDeepseekV4Tuning("deepseek-v4-pro", PRO_INTRO, options)
  });
}
