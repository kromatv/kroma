const CHANNELS = [
  { at: 0, weight: 0.2126 },
  { at: 2, weight: 0.7152 },
  { at: 4, weight: 0.0722 },
] as const;

/** One channel of a `#RRGGBB` colour, and NaN for anything written otherwise. */
const channel = (hex: string, at: number): number =>
  Number.parseInt(String(/^#([0-9a-f]{6})$/i.exec(hex)?.[1]).slice(at, at + 2), 16);

const luminanceChannel = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string): number =>
  CHANNELS.reduce((sum, { at, weight }) => sum + weight * luminanceChannel(channel(hex, at)), 0);

/** `rgba` composited once over the opaque `ground`, as a `#RRGGBB` colour. */
export const blend = (rgba: string, ground: string): string => {
  const values = Array.from(rgba.matchAll(/[\d.]+/g), Number);
  const alpha = Number(values.pop());
  const mixed = values.map((value, i) => value * alpha + channel(ground, 2 * i) * (1 - alpha));
  return `#${mixed.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
};

/** The WCAG contrast ratio of two `#RRGGBB` colours. */
export const contrast = (a: string, b: string): number => {
  const both = [luminance(a), luminance(b)];
  return (Math.max(...both) + 0.05) / (Math.min(...both) + 0.05);
};
