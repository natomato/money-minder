// The color palette shared by Streams and Moments: stored palette names and
// their visual styles. UI-only; the Scenario projection knows nothing about
// colors.

/** Each palette color's Tailwind classes: as a fill, as text, as a border. */
export const PALETTE = {
  SKY_BLUE: {
    bg: "bg-sky-500",
    text: "text-sky-500",
    border: "border-sky-500",
  },
  PURPLE: {
    bg: "bg-purple-500",
    text: "text-purple-500",
    border: "border-purple-500",
  },
  RED: { bg: "bg-red-500", text: "text-red-500", border: "border-red-500" },
  GREEN: {
    bg: "bg-green-500",
    text: "text-green-500",
    border: "border-green-500",
  },
  ORANGE: {
    bg: "bg-orange-500",
    text: "text-orange-500",
    border: "border-orange-500",
  },
  YELLOW: {
    bg: "bg-yellow-500",
    text: "text-yellow-500",
    border: "border-yellow-500",
  },
  DEFAULT: {
    bg: "bg-slate-500",
    text: "text-slate-500",
    border: "border-slate-500",
  },
} as const satisfies Record<
  string,
  { bg: string; text: string; border: string }
>;

/** A stored palette name, e.g. "SKY_BLUE". */
export type PaletteColor = keyof typeof PALETTE;

/** Every palette color, in the order a color picker lists them. */
export const PALETTE_COLORS = Object.keys(PALETTE) as PaletteColor[];

export function isPaletteColor(color: unknown): color is PaletteColor {
  return typeof color === "string" && color in PALETTE;
}

/** The stored palette name, or DEFAULT if it isn't one. */
export function paletteColor(color: string, name: string): PaletteColor {
  if (isPaletteColor(color)) return color;
  console.warn(
    `${name} had an invalid color ${color} that was changed to "DEFAULT"`,
  );
  return "DEFAULT";
}
