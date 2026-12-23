// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { watchByHand } from '#site/lib/watcher.fixture';
import { SceneCanvas } from './scene-canvas.component';

vi.mock('@react-three/fiber', () => ({
  Canvas: ({ frameloop }: { frameloop: string }) => <p>draws {frameloop}</p>,
}));

const view = () => expect.unreachable('nothing is drawn');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SceneCanvas', () => {
  it('draws only while it is on screen', () => {
    const { enter, leave } = watchByHand();
    render(
      <SceneCanvas fieldOfView={20} view={view}>
        {null}
      </SceneCanvas>,
    );
    expect(screen.getByText('draws never')).toBeDefined();

    act(() => enter());
    expect(screen.getByText('draws always')).toBeDefined();

    act(() => leave());

    expect(screen.getByText('draws never')).toBeDefined();
  });

  it('draws only what changes once the reader stopped it', () => {
    const { enter } = watchByHand();
    render(
      <SceneCanvas fieldOfView={20} view={view} isHeld>
        {null}
      </SceneCanvas>,
    );

    act(() => enter());

    expect(screen.getByText('draws demand')).toBeDefined();
  });

  it('stays hidden until the scene has been drawn', () => {
    watchByHand();

    const { container } = render(
      <SceneCanvas fieldOfView={20} view={view}>
        {null}
      </SceneCanvas>,
    );

    expect(container.querySelector('.scene-live-open')).toBeNull();
  });
});
