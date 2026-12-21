// @vitest-environment jsdom
import { DEFAULT_SUB_APPEARANCE } from '@kromatv/ui';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ITEM, cleanupEngineFixture, open, resetEngineFixture } from './engine/engine.fixture';

interface Pip {
  external: boolean;
  elsewhere: boolean;
  startPip: () => void;
}

vi.mock('./video-surface.component', () => ({
  VideoSurface: ({ children }: { children: (pip: Pip) => ReactNode }) =>
    children({ external: false, elsewhere: false, startPip: () => undefined }),
}));
vi.mock('./player-chrome.component', () => ({
  PlayerChrome: ({ compact }: { compact: boolean }) => (
    <span>{compact ? 'compact chrome' : 'full chrome'}</span>
  ),
}));
vi.mock('./room/room-chrome.component', () => ({
  RoomSight: () => null,
  RoomBeside: ({ children }: { children: ReactNode }) => children,
}));

const { PlayerVideo } = await import('./player-video.component');

beforeEach(resetEngineFixture);
afterEach(cleanupEngineFixture);

describe('the picture of a phone player', () => {
  it('draws the compact chrome while the picture is not fullscreen', () => {
    const { result } = open();

    render(
      <PlayerVideo
        engine={result.current}
        item={ITEM}
        cue=""
        appearance={DEFAULT_SUB_APPEARANCE}
        statsOn={false}
        onToggleStats={vi.fn()}
        fill={false}
        onZoom={vi.fn()}
        onBack={vi.fn()}
        onOpenSheet={vi.fn()}
        nativeSubtitle={null}
        fullscreen={false}
      />,
    );

    expect(screen.getByText('compact chrome')).toBeTruthy();
  });
});
