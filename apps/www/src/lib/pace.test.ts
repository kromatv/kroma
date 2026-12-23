import { describe, expect, it } from 'vitest';
import type { Device } from './device';
import { Pace } from './pace';

const aDevice = (): Device => ({ usual: 24, tooSlowFor: 0 });

function draw(pace: Pace, frames: number, elapsed: number) {
  for (let frame = 0; frame < frames; frame += 1) {
    pace.tick(elapsed);
  }
  return pace.scale;
}

describe('Pace', () => {
  it('keeps the picture sharp while the frames come on time', () => {
    const pace = new Pace(1, aDevice());

    expect(draw(pace, 48, 16)).toBe(1);
    expect(draw(pace, 48, 24)).toBe(1);
  });

  it('draws less sharply after a whole run of slow frames, not before', () => {
    const pace = new Pace(1, aDevice());

    expect(draw(pace, 23, 40)).toBe(1);
    expect(draw(pace, 1, 40)).toBe(0.75);
    expect(draw(pace, 23, 40)).toBe(0.75);
    expect(draw(pace, 1, 40)).toBe(0.5625);
  });

  it('does not wait for a whole run when a second has gone by', () => {
    const pace = new Pace(1, aDevice());

    expect(draw(pace, 4, 250)).toBe(1);
    expect(draw(pace, 1, 250)).toBe(0.75);
  });

  it('is not fooled by a page that was hidden for a while', () => {
    const pace = new Pace(1, aDevice());

    draw(pace, 1, 60_000);

    expect(draw(pace, 28, 16)).toBe(1);
  });

  it('forgives a few long frames among many short ones', () => {
    const pace = new Pace(1, aDevice());

    draw(pace, 6, 16);
    draw(pace, 11, 60);

    expect(draw(pace, 7, 16)).toBe(1);
  });

  it('stays where the device has caught up', () => {
    const pace = new Pace(2, aDevice());

    expect(draw(pace, 24, 40)).toBe(1.5);
    expect(draw(pace, 48, 16)).toBe(1.5);
  });

  it('never goes under half, and stays there if that helped', () => {
    const pace = new Pace(1, aDevice());
    draw(pace, 72, 40);

    expect(draw(pace, 48, 30)).toBe(0.5);
    expect(pace.isTooSlow).toBe(false);
  });

  it('is as sharp as before when fewer pixels are not faster, and other scenes know it', () => {
    const device = aDevice();
    const [pace, next] = [new Pace(1, device), new Pace(1, device)];

    expect(draw(pace, 96, 33)).toBe(1);
    expect(draw(next, 48, 33)).toBe(1);
    expect(device.usual).toBeCloseTo(36.3);
    expect(pace.isTooSlow).toBe(false);
  });

  it('gives up on a device that is hopeless even then', () => {
    const device = aDevice();
    const pace = new Pace(1, device);

    draw(pace, 30, 100);
    expect(pace.isTooSlow).toBe(false);
    draw(pace, 10, 100);

    expect(pace.isTooSlow).toBe(true);
    expect(device.usual).toBe(24);
  });
});
