// @vitest-environment jsdom

import { act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  H,
  installHarness,
  makePb,
  renderController,
} from '#web/features/playback/controller/use-web-controller.fixture';

installHarness();

describe('useWebController controller mapping', () => {
  it('projects the engine state and transport onto the shared contract', () => {
    const { result } = renderController();
    const c = result.current.controller;
    expect(c.cur).toBe(12);
    expect(c.dur).toBe(100);
    expect(c.bufEnd).toBe(40);
    expect(c.playing).toBe(true);
    expect(c.surface).toBe('video');
    expect(c.togglePlay).toBe(H.pb?.togglePlay);
    expect(c.seekTo).toBe(H.pb?.seekTo);
    expect(c.audioFilter).toBe('off');
    expect(c.audioFilterSupported).toBe(true);
  });

  it('offers the boost only where Web Audio can carry it', () => {
    expect(renderController().result.current.controller.volumeMax).toBe(2);

    H.filter = { mode: 'off', setMode: vi.fn(), supported: false };

    expect(renderController().result.current.controller.volumeMax).toBe(1);
  });

  it('plays the film as loud as the person set it by default', () => {
    renderController();

    expect(H.filterGain).toBe(1);
  });

  it('lowers the film by the gain it is given', () => {
    renderController(0.4);

    expect(H.filterGain).toBe(0.4);
  });

  it('passes the subtitle bundle through and derives the audio label', () => {
    const { result } = renderController();
    const c = result.current.controller;
    expect(c.subtitles).toBe(H.subs?.subtitles);
    expect(c.subtitleIndex).toBeNull();
    expect(c.setSubtitle).toBe(H.subs?.setActive);
    expect(result.current.audioLabel).toBe('English 5.1');
    expect(result.current.subtitleLabel).toBe('Off');
  });

  it('offers a single source-honest quality with the codec badge', () => {
    const { result } = renderController();
    expect(result.current.controller.qualities).toEqual([
      { id: 'auto', label: 'player.qualityAuto · HDR' },
    ]);
    expect(result.current.controller.qualityId).toBe('auto');
  });
});

describe('useWebController picture quality', () => {
  it('asks the engine for the quality that is picked, and for its own for one the film lacks', () => {
    const { controller } = renderController().result.current;

    controller.setQuality('auto');
    controller.setQuality('720p');

    expect(H.pb?.setPictureQuality).toHaveBeenNthCalledWith(1, 'auto');
    expect(H.pb?.setPictureQuality).toHaveBeenNthCalledWith(2, 'auto');
  });
});

describe('useWebController audio preference', () => {
  it("remembers the picked track's language, refined by the dub variant", () => {
    H.pb = makePb({
      audioTracks: [
        { index: 0, language: 'eng' },
        { index: 1, language: 'fre', title: 'VFQ AC3 5.1' },
        { index: 2, language: 'fre', title: 'VFF AC3 5.1' },
      ],
    });
    const { result } = renderController();

    result.current.controller.setAudio(1);
    expect(H.pb?.setAudio).toHaveBeenCalledWith(1);
    // VFQ and VFF are two different dubs.
    expect(H.rememberAudio).toHaveBeenCalledWith('fr-CA');

    result.current.controller.setAudio(2);
    expect(H.rememberAudio).toHaveBeenLastCalledWith('fr-FR');
  });

  it('leaves the preference alone for a track that declares no language', () => {
    H.pb = makePb({ audioTracks: [{ index: 0, language: null, title: 'Commentary' }] });
    const { result } = renderController();
    result.current.controller.setAudio(0);
    expect(H.pb?.setAudio).toHaveBeenCalledWith(0);
    expect(H.rememberAudio).not.toHaveBeenCalled();
  });
});

describe('useWebController playbackMode', () => {
  it('is what the engine decided, not what has attached so far', () => {
    for (const mode of ['direct', 'remux', 'transcode'] as const) {
      H.pb = makePb({ mode, useHls: false });
      expect(renderController().result.current.playbackMode).toBe(mode);
    }
  });
});

describe('useWebController notices and failures', () => {
  it('says what a remux did under Quality, and nothing for a direct play', () => {
    H.pb = makePb({ mode: 'remux' });
    expect(renderController().result.current.controller.qualities[0]?.note).toBe(
      'player.repackaged',
    );

    H.pb = makePb({ mode: 'direct' });
    expect(renderController().result.current.controller.qualities[0]?.note).toBeUndefined();
  });

  it('prints a refused stream across the stage, with what to do about it', () => {
    H.pb = makePb({ failure: 'denied' });

    const c = renderController().result.current.controller;

    expect(c.error).toBe('player.streamDenied');
    expect(c.errorHint).toBe('player.streamDeniedHint');
  });

  it('tells the chrome what a wait is on', () => {
    H.pb = makePb({ waiting: true, waitReason: 'buffering' });

    const c = renderController().result.current.controller;

    expect(c.waiting).toBe(true);
    expect(c.waitReason).toBe('buffering');
    expect(c.error).toBeNull();
  });
});

describe('useWebController scrub', () => {
  it('previews a scrub position and commits it as a single seek', () => {
    const { result } = renderController();
    act(() => result.current.controller.scrubPreview(55));
    expect(result.current.controller.seekPreview).toBe(55);
    act(() => result.current.controller.scrubCommit());
    expect(H.pb?.seekTo).toHaveBeenCalledWith(55);
    expect(result.current.controller.seekPreview).toBeNull();
  });

  it('tells the player where a cursor and a drag point, and that a drag let go', () => {
    const aimAt = vi.fn();
    H.pb = makePb({ aimAt });
    const { result } = renderController();

    act(() => result.current.controller.scrubAim?.(40));
    act(() => result.current.controller.scrubPreview(55));
    act(() => result.current.controller.scrubCommit());

    expect(aimAt.mock.calls).toEqual([[40], [55], [null]]);
  });
});

describe('useWebController ended nonce', () => {
  it('bumps endedNonce when the element fires "ended"', () => {
    const { result } = renderController();
    expect(result.current.controller.endedNonce).toBe(0);
    expect(H.endedHandler).toBeTypeOf('function');
    act(() => H.endedHandler?.());
    expect(result.current.controller.endedNonce).toBe(1);
  });

  it('binds nothing before the element mounts', () => {
    H.pb = makePb({ videoRef: { current: null } });
    const { result } = renderController();
    expect(result.current.controller.endedNonce).toBe(0);
    expect(result.current.controller.pipActive).toBe(false);
    expect(H.handlers.ended).toBeUndefined();
  });

  it('drops a scrub commit that was never previewed', () => {
    const { result } = renderController();
    act(() => result.current.controller.scrubCommit());
    expect(H.pb?.seekTo).not.toHaveBeenCalled();
  });

  it('offers a bare quality label for a file with no codec badge', () => {
    H.badge = null;
    const { result } = renderController();
    expect(result.current.controller.qualities).toEqual([
      { id: 'auto', label: 'player.qualityAuto' },
    ]);
  });

  it('honours the shared contract for quality and engine picks', () => {
    const { result } = renderController();
    expect(() => result.current.controller.setQuality?.('auto')).not.toThrow();
    result.current.controller.setEngine?.('an engine of a later build');
    result.current.controller.setEngine?.('shaka');
    expect(H.pb?.setEnginePref).toHaveBeenCalledExactlyOnceWith('shaka');
    expect(result.current.controller.engineId).toBe('auto');
    expect(result.current.controller.engines?.map((e) => e.id)).toEqual([
      'auto',
      'direct',
      'remux',
      'shaka',
    ]);
  });
});
