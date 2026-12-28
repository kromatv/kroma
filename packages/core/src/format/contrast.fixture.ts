type Channels = readonly number[];

function luminance(channels: Channels): number {
  const [r = 0, g = 0, b = 0] = channels.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** One paint of the given alpha over another, both opaque once mixed. */
export function over(paint: Channels, alpha: number, under: Channels): number[] {
  return under.map((c, i) => c * (1 - alpha) + (paint[i] ?? 0) * alpha);
}

/** The contrast of white ink of the given alpha on a ground. */
export function whiteInkOn(ground: Channels, alpha: number): number {
  const ink = over([255, 255, 255], alpha, ground);
  return (luminance(ink) + 0.05) / (luminance(ground) + 0.05);
}
