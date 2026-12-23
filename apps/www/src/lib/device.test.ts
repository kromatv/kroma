// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Device, drawsMotion } from './device';

const asksFor = (what: 'stillness' | 'motion') =>
  vi.stubGlobal('matchMedia', () => ({ matches: what === 'stillness' }));

const canvas = (context: unknown) => {
  const open = vi.fn(() => context);
  const paper = Object.assign(document.createElement('canvas'), { getContext: open });
  vi.spyOn(document, 'createElement').mockReturnValue(paper);
  return open;
};

const aDevice = (known: Partial<Device> = {}): Device => ({ usual: 24, tooSlowFor: 0, ...known });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('drawsMotion', () => {
  it('looks for a graphics card once, and gives back the canvas it looked with', () => {
    asksFor('motion');
    const loseContext = vi.fn();
    const open = canvas({ getExtension: () => ({ loseContext }) });
    const device = aDevice();

    expect([drawsMotion(device), drawsMotion(device)]).toEqual([true, true]);

    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('webgl2', { failIfMajorPerformanceCaveat: true });
    expect(loseContext).toHaveBeenCalledTimes(1);
  });

  it('says yes where the canvas cannot be given back', () => {
    asksFor('motion');
    canvas({ getExtension: () => null });

    expect(drawsMotion(aDevice())).toBe(true);
  });

  it('says no where the browser draws without one', () => {
    asksFor('motion');
    canvas(null);

    expect(drawsMotion(aDevice())).toBe(false);
  });

  it('says no to a reader who asked for less motion, without looking', () => {
    asksFor('stillness');
    const open = canvas({});

    expect(drawsMotion(aDevice({ hasCard: true }))).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });

  it('says no once two scenes were too slow', () => {
    asksFor('motion');

    expect(drawsMotion(aDevice({ hasCard: true, tooSlowFor: 1 }))).toBe(true);
    expect(drawsMotion(aDevice({ hasCard: true, tooSlowFor: 2 }))).toBe(false);
  });
});
