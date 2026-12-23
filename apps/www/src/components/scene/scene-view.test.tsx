// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { use, useEffect } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deviceByHand } from '#site/lib/device.fixture';
import { watchByHand } from '#site/lib/watcher.fixture';
import { SceneRoomContext } from './scene-room.context';
import { SceneView } from './scene-view.component';

function Scene() {
  const { open, lose, giveUp } = use(SceneRoomContext);
  useEffect(() => open(), [open]);
  return (
    <p>
      live
      <button type="button" onClick={lose}>
        lose
      </button>
      <button type="button" onClick={giveUp}>
        give up
      </button>
    </p>
  );
}

const view = (
  <SceneView picture={<span>still</span>} label="A house">
    <Scene />
  </SceneView>
);

const asksFor = (what: 'stillness' | 'motion') =>
  vi.stubGlobal('matchMedia', () => ({ matches: what === 'stillness' }));

const isPictureGone = () => screen.getByText('still').closest('.scene-picture-gone') !== null;

const press = (name: string) => fireEvent.click(screen.getByText(name));

function comeNear() {
  asksFor('motion');
  const watcher = watchByHand();
  render(view);
  act(() => watcher.enter());
  return watcher;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SceneView', () => {
  it('is a picture on the page the server sends', () => {
    const page = renderToString(view);

    expect(page).toContain('still');
    expect(page).not.toContain('live');
  });

  it('comes alive once the reader is near, and only then lets the picture go', () => {
    asksFor('motion');
    deviceByHand();
    const { enter } = watchByHand();
    render(view);
    expect(screen.queryByText('live')).toBeNull();
    expect(isPictureGone()).toBe(false);

    act(() => enter());

    expect(screen.getByText('live')).toBeDefined();
    expect(isPictureGone()).toBe(true);
  });

  it('gives back what the scene took once the reader is far away', () => {
    deviceByHand();
    const { leave } = comeNear();

    act(() => leave());

    expect(screen.queryByText('live')).toBeNull();
    expect(isPictureGone()).toBe(false);
  });

  it('stays a picture for a reader who asked for less motion', () => {
    asksFor('stillness');
    const { enter } = watchByHand();
    render(view);

    act(() => enter());

    expect(screen.queryByText('live')).toBeNull();
  });

  it('stays a picture on a device with no graphics card', () => {
    deviceByHand({ hasCard: false });

    comeNear();

    expect(screen.queryByText('live')).toBeNull();
  });

  it('tries again when the browser takes the canvas away, but not for ever', () => {
    deviceByHand();
    comeNear();

    press('lose');
    press('lose');
    expect(screen.getByText('live')).toBeDefined();
    expect(isPictureGone()).toBe(true);
    press('lose');

    expect(screen.queryByText('live')).toBeNull();
    expect(isPictureGone()).toBe(false);
  });

  it('is a picture again on a device that is too slow, and remembers it', () => {
    const device = deviceByHand();
    comeNear();

    press('give up');

    expect(screen.queryByText('live')).toBeNull();
    expect(isPictureGone()).toBe(false);
    expect(device.tooSlowFor).toBe(1);
  });

  it('is named for a reader who hears the page, or left out', () => {
    watchByHand();
    asksFor('motion');

    const { container } = render(<SceneView picture={null}>{null}</SceneView>);
    render(view);

    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('img', { name: 'A house' })).toBeDefined();
  });
});
