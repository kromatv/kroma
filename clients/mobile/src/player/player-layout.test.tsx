// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 44, right: 0, bottom: 34, left: 0 }),
}));

import { PlayerLayout } from './player-layout.component';

afterEach(cleanup);

const mounted = vi.fn();
const released = vi.fn();
function Video() {
  const [position, setPosition] = useState(0);
  useEffect(() => {
    mounted();
    return released;
  }, []);
  return <button onClick={() => setPosition((value) => value + 10)}>Video at {position}</button>;
}
const BAND = { x: 0, y: 433, width: 626, height: 24 };
const layout = (fullscreen: boolean, fold: typeof BAND | null = null) => (
  <PlayerLayout
    fullscreen={fullscreen}
    fold={fold}
    video={<Video />}
    header={<span>Player header</span>}
    transport={<span>Playback strip</span>}
    details={<span>Title and tracks</span>}
  >
    <span>Panels</span>
  </PlayerLayout>
);

it('keeps the same video instance and playback state through fullscreen transitions', () => {
  const { rerender, unmount } = render(layout(false));
  fireEvent.click(screen.getByRole('button', { name: 'Video at 0' }));
  rerender(layout(true));
  expect(screen.getByRole('button', { name: 'Video at 10' })).toBeTruthy();
  expect(screen.queryByText('Player header')).toBeNull();
  expect(screen.queryByText('Playback strip')).toBeNull();
  expect(screen.getByText('Panels')).toBeTruthy();
  rerender(layout(false));
  expect(screen.getByRole('button', { name: 'Video at 10' })).toBeTruthy();
  expect(screen.getByText('Title and tracks')).toBeTruthy();
  expect(mounted).toHaveBeenCalledOnce();
  expect(released).not.toHaveBeenCalled();
  unmount();
  expect(released).toHaveBeenCalledOnce();
});

it('keeps the same video instance as the screen folds and opens flat again', () => {
  const { rerender } = render(layout(false));
  fireEvent.click(screen.getByRole('button', { name: 'Video at 0' }));

  rerender(layout(false, BAND));
  const folded = screen.getByRole('button', { name: 'Video at 10' });
  rerender(layout(false));

  expect(folded).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Video at 10' })).toBeTruthy();
  expect(mounted).toHaveBeenCalledOnce();
  expect(released).not.toHaveBeenCalled();
});

it('draws every control on the far side of the fold, even after a fullscreen press', () => {
  render(layout(true, BAND));

  expect(screen.getByText('Player header')).toBeTruthy();
  expect(screen.getByText('Playback strip')).toBeTruthy();
  expect(screen.getByText('Title and tracks')).toBeTruthy();
  expect(screen.getByText('Panels')).toBeTruthy();
});

it('docks the transport at the bottom of the far side, under the title and tracks', () => {
  render(layout(false, BAND));

  const details = screen.getByText('Title and tracks');
  const transport = screen.getByText('Playback strip');

  expect(
    details.compareDocumentPosition(transport) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
