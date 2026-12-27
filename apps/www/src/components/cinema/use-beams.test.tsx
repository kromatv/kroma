import { render, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { shineBeams } from '#site/lib/beams/beams';
import { deviceByHand } from '#site/lib/device.fixture';
import { useBeams } from './use-beams.hook';

vi.mock('#site/lib/beams/beams', () => ({ shineBeams: vi.fn() }));

const light = { play: vi.fn(), pause: vi.fn(), stop: vi.fn() };

function Top() {
  const { canvas, lamp, words } = useBeams(2);
  return (
    <div ref={words}>
      <canvas ref={canvas} />
      <span ref={lamp} />
    </div>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.mocked(shineBeams).mockReturnValue(light);
});

describe('useBeams', () => {
  it('shines from the lamp behind the words until the page goes', () => {
    deviceByHand();

    const { container, unmount } = render(<Top />);

    const canvas = container.querySelector('canvas');
    const lamp = container.querySelector('span');
    expect(shineBeams).toHaveBeenCalledWith({
      canvas,
      lamp,
      words: container.firstChild,
      color: 2,
    });
    expect(light.play).toHaveBeenCalledTimes(1);
    unmount();
    expect(light.stop).toHaveBeenCalledTimes(1);
  });

  it('stands still on a device with no graphics card', () => {
    deviceByHand({ hasCard: false });

    render(<Top />);

    expect(shineBeams).toHaveBeenCalledTimes(1);
    expect(light.play).not.toHaveBeenCalled();
  });

  it('shines nowhere while there is no canvas', () => {
    renderHook(() => useBeams());

    expect(shineBeams).not.toHaveBeenCalled();
  });
});
