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

/** Text in a palette color, e.g. a Stream's name. */
export const PALETTE_TEXT_CLASSES: Record<PaletteColor, string> = {
  SKY_BLUE: "text-sky-500",
  RED: "text-red-500",
  PURPLE: "text-purple-500",
  ORANGE: "text-orange-500",
  GREEN: "text-green-500",
  YELLOW: "text-yellow-500",
  DEFAULT: "text-slate-500",
} as const;

/** A border in a palette color, e.g. an Invalid Stream's dashed line. */
export const PALETTE_BORDER_CLASSES: Record<PaletteColor, string> = {
  SKY_BLUE: "border-sky-500",
  RED: "border-red-500",
  PURPLE: "border-purple-500",
  ORANGE: "border-orange-500",
  GREEN: "border-green-500",
  YELLOW: "border-yellow-500",
  DEFAULT: "border-slate-500",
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
