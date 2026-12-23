const segmenter = new Intl.Segmenter();

// Control characters, invisible characters and direction overrides that can disguise text.
// The joiner and the variation selectors are invisible too, but emoji are built with them.
const FORBIDDEN =
  /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\p{Bidi_Control}\u2800[\p{Default_Ignorable_Code_Point}--[\u200D\uFE0E\uFE0F]]]/v;
const LOOSE_JOINER =
  /(?<!\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]?)\u200D|\u200D(?!\p{Extended_Pictographic})/u;
/** A letter, digit, sign or emoji. Accents and spaces alone cannot be seen. */
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

// One visible character can carry unlimited combining marks, so cap the raw size too.
const MAX_UNITS_PER_CHARACTER = 12;

/** Trims, collapses whitespace and checks the length in visible characters. */
export function cleanText(input: unknown, min: number, max: number): string | null {
  if (typeof input !== "string" || input.length > max * MAX_UNITS_PER_CHARACTER) return null;
  const text = input.trim().replace(/\s+/g, " ");
  if (FORBIDDEN.test(text) || LOOSE_JOINER.test(text)) return null;
  if (text && !VISIBLE.test(text)) return null;
  const length = [...segmenter.segment(text)].length;
  return length >= min && length <= max ? text : null;
}
