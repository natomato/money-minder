// Stream color palette: stored palette names and their visual styles.
// UI-only; the Scenario projection knows nothing about colors.

export const STREAM_COLORS = {
  SKY_BLUE: "SKY_BLUE",
  PURPLE: "PURPLE",
  RED: "RED",
  GREEN: "GREEN",
  ORANGE: "ORANGE",
  YELLOW: "YELLOW",
  DEFAULT: "DEFAULT",
} as const;
export type StreamColor = keyof typeof STREAM_COLORS;

export const CHART_COLORS: Record<StreamColor, string> = {
  SKY_BLUE: "bg-sky-500",
  RED: "bg-red-500",
  PURPLE: "bg-purple-500",
  ORANGE: "bg-orange-500",
  GREEN: "bg-green-500",
  YELLOW: "bg-yellow-500",
  DEFAULT: "bg-slate-500",
} as const;

export function standardColor(color: string, name: string): StreamColor {
  const valid = Object.keys(STREAM_COLORS).includes(color);
  if (valid) {
    return color as StreamColor;
  }
  console.warn(
    `Stream ${name}, had an invalid color ${color} that was changed to "DEFAULT"`,
  );
  return "DEFAULT" as StreamColor;
}
