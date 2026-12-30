import { describe, expect, it } from 'vitest';
import { planStream } from './plan';
import { GOOGLE_CAST_RUNGS } from './rungs';
import { castItem } from './testing';

const [GOOGLE_TV, GOOGLE_TV_1080, CHROMECAST] = GOOGLE_CAST_RUNGS;
const NO_SUBTITLE = { audioIndex: 1, subtitleIndex: null };

function rung(at: typeof GOOGLE_TV) {
  if (!at) {
    throw new Error('no such rung');
  }
  return at;
}

describe('planStream', () => {
  it.each(['mkv', 'mp4', 'webm'])('copies what the TV decodes out of a %s', (container) => {
    const plan = planStream(castItem({ container }), rung(GOOGLE_TV), NO_SUBTITLE);

    expect(plan).toEqual({
      aac: false,
      declaration: {
        videoCodecs: ['hevc', 'h264', 'vp9'],
        copyCodecs: ['aac'],
        maxFrame: undefined,
        cast: true,
        subtitle: undefined,
      },
    });
  });

  it('transcodes Dolby audio to AAC, which Cast only passes through', () => {
    const item = castItem({
      audioTracks: [{ index: 1, codec: 'eac3', channels: 6, language: 'eng', default: true }],
    });

    expect(planStream(item, rung(GOOGLE_TV), NO_SUBTITLE).aac).toBe(true);
  });

  it('copies the chosen sound when another language alone needs AAC', () => {
    const item = castItem({
      audioTracks: [
        { index: 0, codec: 'eac3', channels: 6, language: 'eng', default: true },
        { index: 1, codec: 'aac', channels: 2, language: 'fre', default: false },
      ],
    });

    expect(planStream(item, rung(GOOGLE_TV), NO_SUBTITLE).aac).toBe(false);
  });

  it('holds a film to 1080p on the second rung', () => {
    const { declaration } = planStream(castItem(), rung(GOOGLE_TV_1080), NO_SUBTITLE);

    expect(declaration.maxFrame).toEqual({ width: 1920, height: 1080 });
  });

  it('asks for H.264 alone on a Chromecast', () => {
    const { declaration } = planStream(castItem(), rung(CHROMECAST), NO_SUBTITLE);

    expect(declaration.videoCodecs).toEqual(['h264']);
  });

  it('carries the chosen subtitle in the master', () => {
    const choice = { audioIndex: 1, subtitleIndex: 3 };

    expect(planStream(castItem(), rung(GOOGLE_TV), choice).declaration.subtitle).toBe('3');
  });
});
