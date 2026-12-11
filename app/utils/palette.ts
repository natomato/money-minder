// The color palette shared by Streams and Moments: stored palette names and
// their visual styles. UI-only; the Scenario projection knows nothing about
// colors.

export const PALETTE = {
  SKY_BLUE: "SKY_BLUE",
  PURPLE: "PURPLE",
  RED: "RED",
  GREEN: "GREEN",
  ORANGE: "ORANGE",
  YELLOW: "YELLOW",
  DEFAULT: "DEFAULT",
} as const;
export type PaletteColor = keyof typeof PALETTE;

export const PALETTE_CLASSES: Record<PaletteColor, string> = {
  SKY_BLUE: "bg-sky-500",
  RED: "bg-red-500",
  PURPLE: "bg-purple-500",
  ORANGE: "bg-orange-500",
  GREEN: "bg-green-500",
  YELLOW: "bg-yellow-500",
  DEFAULT: "bg-slate-500",
} as const;

/** The stored palette name, or DEFAULT if it isn't one. */
export function paletteColor(color: string, name: string): PaletteColor {
  if (color in PALETTE) {
    return color as PaletteColor;
  }
  console.warn(
    `${name} had an invalid color ${color} that was changed to "DEFAULT"`,
  );
  return "DEFAULT";
}
