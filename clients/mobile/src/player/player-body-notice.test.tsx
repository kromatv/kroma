// @vitest-environment jsdom

import { act, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FILM, openPlayer, part, resetStage, stage } from './player-body.fixture';

beforeEach(resetStage);
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('what the player says about its subtitles', () => {
  it('says they are being prepared', () => {
    stage.subs.loading = true;

    openPlayer();

    expect(part('video').notice).toBe('player.subPreparing');
  });

  it('says one cannot be read, for a moment', () => {
    vi.useFakeTimers();
    const { again } = openPlayer();
    stage.subs = { ...stage.subs, failed: new Set([4]) };
    again();
    const said = part('video').notice;

    act(() => {
      vi.advanceTimersByTime(2500);
    });

    expect(said).toBe('error.subtitleUnavailable');
    expect(part('video').notice).toBeNull();
  });

  it('says nothing when a new title forgets the failures', () => {
    stage.subs.failed = new Set([4]);
    const { again } = openPlayer();
    stage.subs = { ...stage.subs, failed: new Set() };

    again();

    expect(part('details').subtitle).toBe('player.subtitlesOff');
  });
});

describe('the details under the video', () => {
  it('names the audio track that plays', () => {
    stage.engine.audioIndex = 1;

    openPlayer();

    expect(part('details').audio).not.toBe('player.noAudioTracks');
  });

  it('says so when the title has no audio track', () => {
    openPlayer({ item: { ...FILM, audio: null, audioTracks: [] } });

    expect(part('details').audio).toBe('player.noAudioTracks');
  });
});
