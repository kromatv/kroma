const WEIGHTS = [0.2126, 0.7152, 0.0722];

const channel = (hex: string, at: number): number => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) {
    throw new Error(`not a hex colour: ${hex}`);
  }
  return Number.parseInt(hex.slice(2 * at + 1, 2 * at + 3), 16);
};

const luminanceChannel = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string): number =>
  WEIGHTS.reduce((sum, weight, at) => sum + weight * luminanceChannel(channel(hex, at)), 0);

/** `rgba` composited once over the opaque `ground`, as a `#RRGGBB` colour. */
export const blend = (rgba: string, ground: string): string => {
  const values = Array.from(rgba.matchAll(/[\d.]+/g), Number);
  const alpha = values[3] ?? 1;
  const mixed = values
    .slice(0, 3)
    .map((value, at) => value * alpha + channel(ground, at) * (1 - alpha));
  return `#${mixed.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
};

/** The WCAG contrast ratio of two `#RRGGBB` colours. */
export const contrast = (a: string, b: string): number => {
  const both = [luminance(a), luminance(b)];
  return (Math.max(...both) + 0.05) / (Math.min(...both) + 0.05);
};
