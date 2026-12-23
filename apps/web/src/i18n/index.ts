import { en } from "./en.ts";
import { sr } from "./sr.ts";

export type StringKey = keyof typeof sr;
type Language = "sr" | "en";

const SPOKEN_HERE = new Set(["sr", "bs", "hr", "sh", "cnr"]);

export function pickLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split("-")[0]!;
    if (SPOKEN_HERE.has(base)) return "sr";
    if (base === "en") return "en";
  }
  return "en";
}

export const language = pickLanguage(globalThis.navigator?.languages ?? []);
const texts = language === "sr" ? sr : en;

export function tr(key: StringKey): string {
  return texts[key];
}
