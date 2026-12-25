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
  it('sends an MP4 with one AAC track as the file itself', () => {
    expect(planStream(castItem(), rung(GOOGLE_TV), NO_SUBTITLE)).toEqual({
      kind: 'direct',
      contentType: 'video/mp4',
    });
  });

  it('sends a WebM as the file with its own type', () => {
    const item = castItem({
      container: 'webm',
      video: { codec: 'vp9', width: 1920, height: 1080, hdr: false, bitDepth: 8 },
      audioTracks: [{ index: 1, codec: 'opus', channels: 2, language: null, default: true }],
    });

    expect(planStream(item, rung(GOOGLE_TV), NO_SUBTITLE)).toEqual({
      kind: 'direct',
      contentType: 'video/webm',
    });
  });

  it('remuxes a Matroska file, which the receiver does not demux', () => {
    const plan = planStream(castItem({ container: 'mkv' }), rung(GOOGLE_TV), NO_SUBTITLE);

    expect(plan).toEqual({
      kind: 'remux',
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

  it('remuxes a file with two audio tracks, since the receiver switches none', () => {
    const item = castItem({
      audioTracks: [
        { index: 1, codec: 'aac', channels: 2, language: 'eng', default: true },
        { index: 2, codec: 'aac', channels: 2, language: 'fre', default: false },
      ],
    });

    expect(planStream(item, rung(GOOGLE_TV), NO_SUBTITLE).kind).toBe('remux');
  });

  it('transcodes Dolby audio to AAC, which Cast only passes through', () => {
    const item = castItem({
      audioTracks: [{ index: 1, codec: 'eac3', channels: 6, language: 'eng', default: true }],
    });

    expect(planStream(item, rung(GOOGLE_TV), NO_SUBTITLE)).toMatchObject({
      kind: 'remux',
      aac: true,
    });
  });

  it('holds a 4K film to 1080p on the second rung', () => {
    const item = castItem({
      video: { codec: 'hevc', width: 3840, height: 2160, hdr: true, bitDepth: 10 },
    });

    expect(planStream(item, rung(GOOGLE_TV), NO_SUBTITLE).kind).toBe('direct');
    expect(planStream(item, rung(GOOGLE_TV_1080), NO_SUBTITLE)).toMatchObject({
      kind: 'remux',
      declaration: { maxFrame: { width: 1920, height: 1080 } },
    });
  });

  it('asks for H.264 alone on a Chromecast', () => {
    const item = castItem({
      video: { codec: 'hevc', width: 1920, height: 1080, hdr: false, bitDepth: 10 },
    });

    expect(planStream(item, rung(CHROMECAST), NO_SUBTITLE)).toMatchObject({
      kind: 'remux',
      declaration: { videoCodecs: ['h264'] },
    });
  });

  it('remuxes a Dolby Vision profile 5 film, which no rung draws', () => {
    const item = castItem({
      video: {
        codec: 'hevc',
        width: 3840,
        height: 2160,
        hdr: true,
        bitDepth: 10,
        hdrFormat: 'dolbyVision',
        dolbyVisionProfile: 5,
      },
    });

    expect(planStream(item, rung(GOOGLE_TV), NO_SUBTITLE).kind).toBe('remux');
  });

  it('carries the chosen subtitle in the remux master', () => {
    const plan = planStream(castItem({ container: 'mkv' }), rung(GOOGLE_TV), {
      audioIndex: 1,
      subtitleIndex: 3,
    });

    expect(plan).toMatchObject({ kind: 'remux', declaration: { subtitle: '3' } });
  });
});
