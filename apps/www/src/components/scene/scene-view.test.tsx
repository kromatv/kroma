// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { use, useEffect } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { watchByHand } from '#site/lib/watcher.fixture';
import { OpenContext } from './open.context';
import { SceneView } from './scene-view.component';

function Scene() {
  const open = use(OpenContext);
  useEffect(() => open(), [open]);
  return <p>live</p>;
}

const view = (
  <SceneView picture={<span>still</span>} label="A house">
    <Scene />
  </SceneView>
);

const asksFor = (what: 'stillness' | 'motion') =>
  vi.stubGlobal('matchMedia', () => ({ matches: what === 'stillness' }));

const isPictureGone = () => screen.getByText('still').closest('.scene-picture-gone') !== null;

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
    const { enter } = watchByHand();
    render(view);
    expect(screen.queryByText('live')).toBeNull();
    expect(isPictureGone()).toBe(false);

    act(() => enter());

    expect(screen.getByText('live')).toBeDefined();
    expect(isPictureGone()).toBe(true);
  });

  it('gives back what the scene took once the reader is far away', () => {
    asksFor('motion');
    const { enter, leave } = watchByHand();
    render(view);
    act(() => enter());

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

  it('is named for a reader who hears the page, or left out', () => {
    watchByHand();
    asksFor('motion');

    const { container } = render(<SceneView picture={null}>{null}</SceneView>);
    render(view);

    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('img', { name: 'A house' })).toBeDefined();
  });
});
