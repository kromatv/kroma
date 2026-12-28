import { inOrder } from '../../design/ground';
import type { Ground } from '../../design/icon-design';

/** An SVG as an address a picture can take, whatever letters it holds. */
export function pictureUrl(svg: string): string {
  const bytes = Array.from(new TextEncoder().encode(svg), (byte) => String.fromCodePoint(byte));
  return `data:image/svg+xml;base64,${btoa(bytes.join(''))}`;
}

const percent = (share: number) => `${Number((share * 100).toFixed(2))}%`;

/** The colours of a ground from its first to its last, left to right. */
export function rampOf(ground: Ground): string {
  if (ground.kind === 'plain') {
    return `linear-gradient(90deg, ${ground.ink}, ${ground.ink})`;
  }
  const stops = inOrder(ground.stops).map(({ ink, at }) => `${ink} ${percent(at)}`);
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

/** A ground as CSS draws it. */
export function groundCss(ground: Ground): string {
  if (ground.kind === 'plain') {
    return rampOf(ground);
  }
  const stops = inOrder(ground.stops).map(({ ink, at }) => `${ink} ${percent(at)}`);
  if (ground.kind === 'linear') {
    return `linear-gradient(${ground.angle}deg, ${stops.join(', ')})`;
  }
  const reach = percent(ground.reach);
  const centre = `${percent(ground.x)} ${percent(ground.y)}`;
  return `radial-gradient(${reach} ${reach} at ${centre}, ${stops.join(', ')})`;
}
