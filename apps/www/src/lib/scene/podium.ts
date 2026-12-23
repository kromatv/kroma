import { type BufferGeometry, LatheGeometry, PlaneGeometry, TorusGeometry, Vector2 } from 'three';

const ROUNDED = 0.012;
const CORNER = 8;

const AROUND = 128;

/** How far the light of the rim goes on the ground. */
const REACH = 1.2;

function profileOf(radius: number, tall: number): Vector2[] {
  const middle = radius - ROUNDED;
  const corner = Array.from({ length: CORNER + 1 }, (_, index) => {
    const angle = (Math.PI / 2) * (index / CORNER);
    return new Vector2(middle + ROUNDED * Math.cos(angle), ROUNDED * Math.sin(angle) - ROUNDED);
  });
  return [new Vector2(radius, -tall), ...corner, new Vector2(0, 0)];
}

/** A round step whose top is at 0, and what shines at its foot. */
export function podiumOf(
  radius: number,
  tall: number,
): Record<'body' | 'rim' | 'glow', BufferGeometry> {
  const side = 2 * (radius + REACH);
  return {
    body: new LatheGeometry(profileOf(radius, tall), AROUND),
    rim: new TorusGeometry(radius - 0.004, 0.012, 12, AROUND).rotateX(Math.PI / 2),
    glow: new PlaneGeometry(side, side).rotateX(-Math.PI / 2),
  };
}
