// @vitest-environment jsdom

import { declared } from '@kromatv/ui/testing';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { spacing } from '#mobile/lib/theme';

const scrub = vi.hoisted((): { compact?: boolean } => ({}));

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('./scrub-bar.component', () => ({
  ScrubBar: (props: { compact?: boolean }) => {
    scrub.compact = props.compact;
    return null;
  },
}));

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

  it('offers a window of its own beside fullscreen, where the player has one', () => {
    const onPip = vi.fn();
    render(<PortraitPlaybackStrip engine={engine()} onPip={onPip} onFullscreen={vi.fn()} />);

    const offered = screen.getAllByRole('button').map((one) => one.getAttribute('aria-label'));
    fireEvent.click(screen.getByRole('button', { name: 'player.pip' }));

    expect(offered).toEqual(['player.pip', 'player.fullscreen']);
    expect(onPip).toHaveBeenCalledOnce();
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

  it('keeps a slim timeline under the picture on a flat screen', () => {
    const { container } = render(
      <PortraitPlaybackStrip engine={engine()} onFullscreen={vi.fn()} />,
    );

    expect(scrub.compact).toBe(true);
    expect(
      container.firstElementChild && declared(container.firstElementChild, 'padding-top'),
    ).toBe('0px');
  });

  it('gives the timeline its full height and room around it on the folded half', () => {
    const { container } = render(
      <PortraitPlaybackStrip engine={engine()} onFullscreen={vi.fn()} folded />,
    );

    expect(scrub.compact).toBe(false);
    expect(
      container.firstElementChild && declared(container.firstElementChild, 'padding-top'),
    ).toBe(`${spacing.sm}px`);
  });
});
