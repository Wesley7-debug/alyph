import type { Platform } from "./platforms";

type GraphemeSegmenter = {
  segment(value: string): Iterable<{ segment: string }>;
};

/** Splits visible grapheme clusters without requiring a runtime dependency. */
export function splitPlatformGraphemes(value: string): string[] {
  const Segmenter = (
    Intl as unknown as {
      Segmenter?: new (
        locales?: string | string[],
        options?: { granularity: "grapheme" },
      ) => GraphemeSegmenter;
    }
  ).Segmenter;

  return Segmenter
    ? [...new Segmenter(undefined, { granularity: "grapheme" }).segment(value)].map(
        ({ segment }) => segment,
      )
    : Array.from(value);
}

const X_URL_PATTERN =
  /\b(?:https?:\/\/|www\.)[^\s<>"']+|(?<![@\w])(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+[\p{L}]{2,}(?:\/[^\s<>"']*)?/giu;
const X_ONE_WEIGHT_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0, 4351],
  [8192, 8205],
  [8208, 8223],
  [8242, 8247],
];
const EMOJI_GRAPHEME = /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u;

function xTextWeight(value: string): number {
  let weight = 0;

  for (const grapheme of splitPlatformGraphemes(value)) {
    if (EMOJI_GRAPHEME.test(grapheme)) {
      weight += 200;
      continue;
    }

    for (const character of grapheme) {
      const codePoint = character.codePointAt(0)!;
      weight += X_ONE_WEIGHT_RANGES.some(
        ([start, end]) => codePoint >= start && codePoint <= end,
      )
        ? 100
        : 200;
    }
  }

  return weight;
}

function xWeightedLength(value: string): number {
  let weighted = 0;
  let cursor = 0;

  for (const match of value.matchAll(X_URL_PATTERN)) {
    const index = match.index ?? 0;
    weighted += xTextWeight(value.slice(cursor, index));
    weighted += 23 * 100;
    cursor = index + match[0].length;
  }

  weighted += xTextWeight(value.slice(cursor));
  return Math.ceil(weighted / 100);
}

/** Returns visible platform length (X weighted units, Bluesky graphemes). */
export function platformTextLength(value: string, platform: Platform): number {
  if (platform === "x") return xWeightedLength(value.normalize("NFC"));
  if (platform === "bluesky") return splitPlatformGraphemes(value).length;
  return Array.from(value).length;
}
