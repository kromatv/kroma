// @vitest-environment jsdom

import type { AmbientRect, AmbientState } from '@kromatv/core';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AmbientGlowProps } from './ambient-glow-types';
import { AmbientGlow } from './ambient-glow.component.web';
import { GLOW_ZONES } from './glow-paint';
import type { GlowWatchOptions } from './watch.web';

const watch = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn() }));

vi.mock('./watch.web', () => ({ watchStageVideo: watch.start }));

afterEach(cleanup);

const PORTRAIT = { width: 900, height: 1600 };
const WIDE = { width: 1920, height: 1080 };

function stateWith(picture: AmbientRect): AmbientState {
  return {
    at: 0,
    watch: { picture, candidate: null, since: 0 },
    seen: GLOW_ZONES.map(() => [1, 0, 0]),
    colors: GLOW_ZONES.map(() => [1, 0, 0]),
  };
}

function glow(props: AmbientGlowProps) {
  watch.start.mockReturnValue(watch.stop);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const view = render(
    <div>
      <AmbientGlow {...props} />
    </div>,
  );
  const options = (): GlowWatchOptions | undefined => watch.start.mock.calls.at(-1)?.[1];
  const layer = () => view.container.firstElementChild?.firstElementChild ?? null;
  const feed = (picture: AmbientRect) => act(() => options()?.onState(stateWith(picture)));
  return { view, options, layer, feed };
}

describe('AmbientGlow on the web', () => {
  it('draws nothing and reads nothing when off', () => {
    const { layer } = glow({ stage: PORTRAIT, aspect: 16 / 9, mode: 'off' });

    expect(layer()).toBeNull();
    expect(watch.start).not.toHaveBeenCalled();
  });

  it('lays a canvas over each stretch the picture leaves empty', () => {
    const { view } = glow({ stage: PORTRAIT, aspect: 16 / 9, mode: 'moderate' });

    const canvases = [...view.container.querySelectorAll('canvas')];

    expect(canvases.map((canvas) => canvas.style.top)).toEqual(['0%', '65.8203125%']);
    expect(canvases[0]?.style.height).toBe('34.1796875%');
  });

  it('stays dark until the first frame is read', () => {
    const { layer, feed } = glow({ stage: PORTRAIT, aspect: 16 / 9, mode: 'moderate' });
    expect(layer()?.getAttribute('style')).toContain('opacity: 0');

    feed({ x: 0, y: 0, w: 1, h: 1 });

    expect(layer()?.getAttribute('style')).toContain('opacity: 1');
  });

  it('lights the bars burned into the film once they are believed', () => {
    const { view, feed } = glow({ stage: WIDE, aspect: 16 / 9, mode: 'high' });
    expect(view.container.querySelectorAll('canvas')).toHaveLength(0);

    feed({ x: 0, y: 0.125, w: 1, h: 0.75 });

    expect(view.container.querySelectorAll('canvas')).toHaveLength(2);
  });

  it('reads once a second while there is nothing to light, and at twenty a second after', () => {
    const { options, feed } = glow({ stage: WIDE, aspect: 16 / 9, mode: 'subtle' });
    expect(options()?.everyMs()).toBe(1000);

    feed({ x: 0, y: 0.125, w: 1, h: 0.75 });

    expect(options()?.everyMs()).toBe(50);
  });

  it('stops reading while hidden', () => {
    const props: AmbientGlowProps = { stage: PORTRAIT, aspect: 16 / 9, mode: 'intense' };
    const { view, layer } = glow(props);

    view.rerender(
      <div>
        <AmbientGlow {...props} hidden />
      </div>,
    );

    expect(watch.stop).toHaveBeenCalled();
    expect(layer()?.getAttribute('style')).toContain('opacity: 0');
  });
});
