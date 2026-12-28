/** A colour as a picker moves through it: `hue` in degrees, the rest from 0 to 1. */
export interface Shade {
  hue: number;
  depth: number;
  light: number;
}

type Channels = readonly [red: number, green: number, blue: number];

function channelsOf(ink: string): Channels {
  const channel = (at: number) => Number.parseInt(ink.slice(at, at + 2), 16) / 255;
  return [channel(1), channel(3), channel(5)];
}

function hueOf([r, g, b]: Channels, most: number, spread: number): number {
  if (spread === 0) {
    return 0;
  }
  if (most === r) {
    return (60 * ((g - b) / spread) + 360) % 360;
  }
  return most === g ? 60 * ((b - r) / spread) + 120 : 60 * ((r - g) / spread) + 240;
}

export function shadeOf(ink: string): Shade {
  const rgb = channelsOf(ink);
  const most = Math.max(...rgb);
  const spread = most - Math.min(...rgb);
  return { hue: hueOf(rgb, most, spread), depth: most === 0 ? 0 : spread / most, light: most };
}

export function inkOf({ hue, depth, light }: Shade): string {
  const channel = (offset: number) => {
    const along = (offset + hue / 60) % 6;
    const value = light - light * depth * Math.max(0, Math.min(along, 4 - along, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`.toUpperCase();
}

const SHORT = /^#?([\da-f])([\da-f])([\da-f])$/i;
const LONG = /^#?([\da-f]{6})$/i;

/** The colour somebody typed, `#3f5`, `3F5EFB` or `#3F5EFB`, or `null`. */
export function typedInk(text: string): string | null {
  const typed = text.trim();
  const [, r = '', g = '', b = ''] = SHORT.exec(typed) ?? [];
  const six = r === '' ? LONG.exec(typed)?.[1] : r + r + g + g + b + b;
  return six ? `#${six.toUpperCase()}` : null;
}
