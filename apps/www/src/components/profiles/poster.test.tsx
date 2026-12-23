// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { materials, perform, propsByHand } from '#site/components/scene/theatre.fixture';
import { ScreenPicture } from '#site/lib/devices/screen-picture';
import { TIME } from '#site/lib/scene/time';
import { Poster } from './poster.component';

beforeEach(() => propsByHand());

afterEach(() => {
  TIME.value = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Poster', () => {
  it('shows the picture of its film', async () => {
    const { state } = await perform(<Poster of="spring" phase={0} />);

    const [screen] = materials(state.scene, ScreenPicture);

    expect(screen?.shown.value?.name).toContain('poster-spring');
  });

  it('hangs in the air, each at its own moment', async () => {
    const { state, wait } = await perform(
      <>
        <Poster of="spring" phase={0} />
        <Poster of="charge" phase={2} />
      </>,
    );
    TIME.value = 1;

    await wait(1);
    const [one, other] = state.scene.children;

    expect(one?.position.y).toBeCloseTo(0.012 * Math.sin(0.9));
    expect(other?.position.y).toBeCloseTo(0.012 * Math.sin(2.9));
    expect(one?.rotation.y).not.toBe(other?.rotation.y);
  });

  it('gives its screen back when it is taken down', async () => {
    const { state, leave } = await perform(<Poster of="spring" phase={0} />);
    const gone = vi.fn();
    materials(state.scene, ScreenPicture)[0]?.addEventListener('dispose', gone);

    await leave();

    expect(gone).toHaveBeenCalledTimes(1);
  });
});
