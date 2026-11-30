// SPDX-License-Identifier: MIT

import { DEEPSEEK_V4_FLASH_INTRO, buildDeepseekV4Tuning } from "./deepseek-v4.js";
import { buildDynamicSystemPrompt } from "./shared-prompt.js";

export function buildDeepseekV4FlashPrompt(options) {
  return buildDynamicSystemPrompt({
    ...options,
    tuningSection: buildDeepseekV4Tuning("deepseek-v4-flash", DEEPSEEK_V4_FLASH_INTRO, options)
  });
}
