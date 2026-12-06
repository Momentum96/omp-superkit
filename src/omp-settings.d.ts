// Host-provided exports consumed by the extension (OMP 18.19).
// These declarations have no runtime implementation or package dependency.
declare module "@oh-my-pi/pi-coding-agent/config/registry" {
  export interface Setting {
    get(scope: object): unknown;
    provenance(scope: object): string;
    override(scope: object, value: unknown): void;
    clearOverride(scope: object): void;
  }
  export function lookup(id: string): Setting | undefined;
}

declare module "@oh-my-pi/pi-coding-agent/config/settings" {
  export function findScopedSettings(cwd?: string, agentDir?: string): object | undefined;
}

declare module "@oh-my-pi/pi-coding-agent/session/magic-keywords" {
  export function containsMagicKeyword(text: string, word: string): boolean;
  export function magicKeywordRanges(text: string, words: readonly string[]): readonly { readonly from: number; readonly to: number }[];
}

declare module "@oh-my-pi/pi-tui/driver/input/decoder" {
  export function decodeInput(data: string, options?: { readonly kitty?: boolean }): readonly (
    { readonly type: "key"; readonly key: { readonly id: string; readonly kind: string } } |
    { readonly type: "paste" | "mouse" | "focus" | "resize" }
  )[];
}
