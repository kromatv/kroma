import { WHEEL_COLORS } from '@kromatv/ui/tokens';

const LED = [0, 0, 1, 0, 5, 0];

const linear = (channel: number) =>
  channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;

/** A hex colour as the light it stands for: red, green and blue from 0 to 1, linear. */
export function lightOf(hex: string): [number, number, number] {
  const channel = (at: number) => linear(Number.parseInt(hex.slice(at, at + 2), 16) / 255);
  return [channel(1), channel(3), channel(5)];
}

/** The six colours of the beams: the ring, or one colour of it with a little of its neighbours. */
export function wheelLedBy(color?: number): string[] {
  if (color === undefined) {
    return [...WHEEL_COLORS];
  }
  return LED.flatMap((step) => {
    const at = (color + step) % WHEEL_COLORS.length;
    return WHEEL_COLORS.slice(at, at + 1);
  });
}
