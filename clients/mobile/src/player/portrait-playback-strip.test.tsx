// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('./scrub-bar.component', () => ({ ScrubBar: () => null }));

const { PortraitPlaybackStrip } = await import('./portrait-playback-strip.component');

function engine() {
  return {
    cur: 192,
    dur: 596,
    buffered: 240,
    playing: true,
    waiting: false,
    togglePlay: vi.fn(),
    seekTo: vi.fn(),
    skip: vi.fn(),
  };
}

describe('the playback strip under the picture', () => {
  it('offers fullscreen on a flat screen', () => {
    const onFullscreen = vi.fn();
    render(<PortraitPlaybackStrip engine={engine()} onFullscreen={onFullscreen} />);

    fireEvent.click(screen.getByRole('button', { name: 'player.fullscreen' }));

    expect(onFullscreen).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'player.pause' })).toBeNull();
  });

  it('carries the transport on the half of a folded screen lying flat', () => {
    const transport = engine();
    render(<PortraitPlaybackStrip engine={transport} onFullscreen={vi.fn()} folded />);

    fireEvent.click(screen.getByRole('button', { name: 'player.pause' }));
    fireEvent.click(screen.getByRole('button', { name: 'player.fwd10' }));

    expect(transport.togglePlay).toHaveBeenCalledOnce();
    expect(transport.skip).toHaveBeenCalledWith(10);
    expect(screen.queryByRole('button', { name: 'player.fullscreen' })).toBeNull();
  });
});
