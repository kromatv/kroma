import { describe, expect, it } from 'vitest';
import type { GoogleCastSnapshot } from './bridge';
import type { Casting } from './casting';
import { afterReport, hear, renditionTrack, reportedPlayhead } from './status';
import { castItem, mediaStatus } from './testing';

const SALON = { id: 'chromecast-1', name: 'Salon', model: null };

function snapshot(over: Partial<GoogleCastSnapshot> = {}): GoogleCastSnapshot {
  return { available: true, devices: [], connected: SALON, media: null, ...over };
}

const REMUX: Casting = {
  item: castItem(),
  choice: { audioIndex: 1, subtitleIndex: null },
  rendition: null,
  textPending: false,
  rung: 0,
  originSec: 597.5,
  playedAt: null,
  pausedAt: null,
};

describe('hear', () => {
  it('says the session is gone once no device is connected', () => {
    expect(hear(snapshot({ connected: null }), 'it1')).toEqual({ kind: 'gone' });
  });

  it('says nothing before the TV reports any media', () => {
    expect(hear(snapshot(), 'it1')).toEqual({ kind: 'quiet' });
  });

  it('says the TV plays something else when another sender loaded it', () => {
    const media = mediaStatus({ itemId: null });

    expect(hear(snapshot({ media }), 'it1')).toEqual({ kind: 'elsewhere' });
    expect(hear(snapshot({ media: { ...media, state: 'idle' } }), 'it1')).toEqual({
      kind: 'quiet',
    });
  });

  it('hands over a report on the title', () => {
    const media = mediaStatus({ state: 'paused' });

    expect(hear(snapshot({ media }), 'it1')).toEqual({ kind: 'report', media });
  });

  it('says why the title ended', () => {
    for (const reason of ['finished', 'cancelled', 'error'] as const) {
      const media = mediaStatus({ state: 'idle', idleReason: reason });

      expect(hear(snapshot({ media }), 'it1')).toEqual({ kind: 'ended', reason });
    }
  });

  it('says nothing of an idle player interrupted by a newer load', () => {
    const media = mediaStatus({ state: 'idle', idleReason: 'interrupted' });

    expect(hear(snapshot({ media }), 'it1')).toEqual({ kind: 'quiet' });
  });
});

describe('reportedPlayhead', () => {
  it('counts a remux from the second it starts at', () => {
    const playhead = reportedPlayhead(REMUX, mediaStatus({ positionSec: 2.5 }), 7);

    expect(playhead).toEqual({ positionMs: 600_000, playing: true, at: 7 });
  });

  it('counts from where the note on the TV says it was loaded', () => {
    const note = { itemId: 'it1', originSec: 1200, audioIndex: 1, rung: 0 };
    const media = mediaStatus({ note, positionSec: 2.5 });

    expect(reportedPlayhead(REMUX, media, 7).positionMs).toBe(1_202_500);
    expect(afterReport({ casting: REMUX, was: null, media, now: 7 }).casting.originSec).toBe(1200);
  });

  it('holds still while the TV buffers', () => {
    expect(reportedPlayhead(REMUX, mediaStatus({ state: 'buffering' }), 0).playing).toBe(false);
  });
});

const after = (over: Partial<Parameters<typeof afterReport>[0]>) =>
  afterReport({ casting: REMUX, was: null, media: mediaStatus(), now: 7, ...over });

describe('afterReport', () => {
  const paused = mediaStatus({ positionSec: 2.5, state: 'paused' });

  it('saves the spot once, when the picture stops', () => {
    const { playhead: moving } = after({});
    const { playhead: still, saveAt } = after({ was: moving, media: paused });

    expect(saveAt).toBe(600_000);
    expect([null, still].map((was) => after({ was, media: paused }).saveAt)).toEqual([null, null]);
  });

  it('remembers when the first picture was shown', () => {
    const { casting: waiting } = after({ media: mediaStatus({ state: 'buffering' }) });
    const { casting: shown } = after({ casting: waiting });
    const { casting: later } = after({ casting: shown, now: 99 });

    expect([waiting, shown, later].map((casting) => casting.playedAt)).toEqual([null, 7, 7]);
  });

  it('asks for no subtitle nobody chose', () => {
    const tracks = [{ id: 3, kind: 'text' as const, name: null, language: null }];

    expect(after({}).casting.textPending).toBe(false);
    expect(after({ media: mediaStatus({ tracks }) }).showTrack).toBeNull();
  });
});

describe('renditionTrack', () => {
  it('finds the text track the master subtitle became', () => {
    const media = mediaStatus({
      tracks: [
        { id: 1, kind: 'video', name: null, language: null },
        { id: 3, kind: 'text', name: 'Subtitles', language: 'fr' },
      ],
    });

    expect(renditionTrack(media)).toBe(3);
    expect(renditionTrack(mediaStatus())).toBeNull();
  });
});
