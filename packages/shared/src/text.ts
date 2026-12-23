const segmenter = new Intl.Segmenter();

// Control characters, invisible characters and direction overrides that can disguise text.
// The zero-width joiner (U+200D) is allowed because emoji use it.
const FORBIDDEN = /[\p{Cc}\p{Cs}\u200B\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/u;

// One visible character can carry unlimited combining marks, so cap the raw size too.
const MAX_UNITS_PER_CHARACTER = 12;

/** Trims, collapses whitespace and checks the length in visible characters. */
export function cleanText(input: unknown, min: number, max: number): string | null {
  if (typeof input !== "string" || input.length > max * MAX_UNITS_PER_CHARACTER) return null;
  const text = input.trim().replace(/\s+/g, " ");
  if (FORBIDDEN.test(text)) return null;
  const length = [...segmenter.segment(text)].length;
  return length >= min && length <= max ? text : null;
}
