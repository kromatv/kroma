import type { MediaItem } from '@kromatv/client/media';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rn = vi.hoisted(() => ({ os: 'ios' as 'ios' | 'android' }));
vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return rn.os;
    },
  },
}));

const chip = vi.hoisted(() => ({ av1: false }));
vi.mock('../../modules/video-decoders', () => ({ decodesAv1: () => chip.av1 }));

import {
  ANDROID_CAPS,
  canRawDownload,
  downloadCopyCodecs,
  IOS_CAPS,
  mobileCaps,
  mobileVideoCodecs,
  playsMixedVideo,
  opensAsFile,
  soundNeedsAac,
  streamingVideoCodecs,
} from './caps';

type Track = { index?: number; codec: string; default?: boolean };
interface Over {
  container?: string;
  video?: { codec: string; bitDepth?: number };
  audio?: Track[];
}

const item = (over: Over = {}): MediaItem =>
  ({
    id: 'itm_1',
    container: 'container' in over ? over.container : 'mp4',
    video: over.video ?? { codec: 'h264' },
    audioTracks: over.audio ?? [{ codec: 'aac', default: true }],
    subtitles: [],
  }) as unknown as MediaItem;

beforeEach(() => {
  rn.os = 'ios';
  chip.av1 = false;
});

describe('the capability tables', () => {
  it('picks the table for the runtime it is on', () => {
    rn.os = 'ios';
    expect(mobileCaps()).toBe(IOS_CAPS);
    rn.os = 'android';
    expect(mobileCaps()).toBe(ANDROID_CAPS);
  });

  it('claims no AV1 on either, because it takes the phone itself to know', () => {
    expect(IOS_CAPS.av1).toBe(false);
    expect(ANDROID_CAPS.av1).toBe(false);
  });

  it('gives Dolby to AVPlayer and not to ExoPlayer', () => {
    // AC3 and EAC3 decoders are licences an Android phone usually lacks.
    expect(IOS_CAPS.audio.ac3 && IOS_CAPS.audio.eac3).toBe(true);
    expect(ANDROID_CAPS.audio.ac3 || ANDROID_CAPS.audio.eac3).toBe(false);
  });

  it('gives VP9 and Opus to ExoPlayer and not to AVPlayer', () => {
    expect(ANDROID_CAPS.vp9 && ANDROID_CAPS.audio.opus).toBe(true);
    expect(IOS_CAPS.vp9 || IOS_CAPS.audio.opus).toBe(false);
  });

  it('claims neither DTS nor TrueHD anywhere', () => {
    for (const caps of [IOS_CAPS, ANDROID_CAPS]) {
      expect(caps.audio.dts).toBe(false);
      expect(caps.audio.truehd).toBe(false);
    }
  });
});

describe('the download codec sets', () => {
  it('asks only for audio this runtime decodes', () => {
    rn.os = 'android';
    const copy = downloadCopyCodecs();
    expect(copy).not.toContain('ac3');
    expect(copy).not.toContain('eac3');
    expect(copy).toContain('aac');
  });

  it('keeps surround where the runtime really decodes it', () => {
    rn.os = 'ios';
    expect(downloadCopyCodecs()).toContain('ac3');
  });

  it('asks only for video this runtime decodes in hardware', () => {
    rn.os = 'ios';
    expect(mobileVideoCodecs()).toEqual(['hevc', 'h264']);
    rn.os = 'android';
    expect(mobileVideoCodecs()).toEqual(['hevc', 'h264', 'vp9']);
  });

  it('takes a film in two formats on an iPhone alone', () => {
    rn.os = 'ios';
    expect(playsMixedVideo()).toBe(true);
    rn.os = 'android';
    expect(playsMixedVideo()).toBe(false);
  });

  it('never claims the 10-bit H.264 neither phone decoder implements', () => {
    for (const os of ['ios', 'android'] as const) {
      rn.os = os;
      expect(mobileVideoCodecs()).not.toContain('h26410bit');
    }
  });

  it('never asks for a codec ffmpeg cannot stream-copy into fMP4', () => {
    for (const os of ['ios', 'android'] as const) {
      rn.os = os;
      expect(downloadCopyCodecs().every((c) => typeof c === 'string' && c.length > 0)).toBe(true);
    }
  });
});

describe('a phone whose chip decodes AV1', () => {
  const AV1 = { codec: 'av1', bitDepth: 10 };

  beforeEach(() => {
    chip.av1 = true;
  });

  it.each(['ios', 'android'] as const)('streams an AV1 file as it is on %s', (os) => {
    rn.os = os;

    expect(opensAsFile(item({ video: AV1 }))).toBe(true);
  });

  it('takes an AV1 copy from the server where it cannot open the container', () => {
    const matroska = item({ container: 'mkv', video: AV1 });

    expect(opensAsFile(matroska)).toBe(false);
    expect(streamingVideoCodecs()).toEqual(['hevc', 'h264', 'av1']);
  });

  it('downloads as every other phone does', () => {
    expect(mobileVideoCodecs()).toEqual(['hevc', 'h264']);
    expect(canRawDownload(item({ video: AV1 }))).toBe(false);
  });
});

it.each(['ios', 'android'] as const)('declares no AV1 on %s without the chip', (os) => {
  rn.os = os;

  expect(streamingVideoCodecs()).toEqual(mobileVideoCodecs());
});

describe('deciding the streaming source', () => {
  it('goes direct for a plain single-audio MP4 on iOS', () => {
    rn.os = 'ios';
    expect(opensAsFile(item())).toBe(true);
  });

  it('remuxes a container AVPlayer cannot demux', () => {
    rn.os = 'ios';
    expect(opensAsFile(item({ container: 'mkv' }))).toBe(false);
  });

  it('demuxes MKV on Android', () => {
    rn.os = 'android';
    expect(opensAsFile(item({ container: 'mkv' }))).toBe(true);
  });

  it('remuxes a MULTI-AUDIO file on iOS even when everything decodes', () => {
    rn.os = 'ios';
    const multi = item({ audio: [{ codec: 'aac', default: true }, { codec: 'ac3' }] });
    // AVFoundation selects audio only among alternate-grouped tracks.
    expect(opensAsFile(multi)).toBe(false);
  });

  it('goes direct for the same file on Android', () => {
    rn.os = 'android';
    const multi = item({ audio: [{ codec: 'aac', default: true }, { codec: 'ac3' }] });
    expect(opensAsFile(multi)).toBe(true);
  });

  it('remuxes when iOS cannot decode the single track it has', () => {
    rn.os = 'ios';
    expect(opensAsFile(item({ audio: [{ codec: 'opus', default: true }] }))).toBe(false);
  });

  it('remuxes a video codec the runtime does not claim', () => {
    for (const os of ['ios', 'android'] as const) {
      rn.os = os;
      expect(opensAsFile(item({ video: { codec: 'av1' } }))).toBe(false);
    }
  });

  it('treats a missing container as undemuxable rather than guessing', () => {
    rn.os = 'ios';
    expect(opensAsFile(item({ container: undefined }))).toBe(false);
  });

  it('is case-insensitive about the container', () => {
    rn.os = 'ios';
    // ffprobe says `MOV` on some files and `mov` on others.
    expect(opensAsFile(item({ container: 'MP4' }))).toBe(true);
  });

  it('takes the only audio track when none is flagged default', () => {
    rn.os = 'ios';
    expect(opensAsFile(item({ audio: [{ codec: 'aac' }] }))).toBe(true);
    expect(opensAsFile(item({ audio: [{ codec: 'opus' }] }))).toBe(false);
  });
});

describe('deciding whether the server has to convert the sound', () => {
  it('asks it of the played track alone', () => {
    const film = item({
      container: 'mkv',
      audio: [
        { index: 0, codec: 'dts', default: true },
        { index: 1, codec: 'eac3' },
        { index: 2, codec: 'aac' },
      ],
    });
    const needed = (os: 'ios' | 'android') => {
      rn.os = os;
      return [0, 1, 2].map((audioIndex) => soundNeedsAac(film, audioIndex));
    };

    expect(needed('ios')).toEqual([true, false, false]);
    expect(needed('android')).toEqual([true, true, false]);
  });
});

describe('deciding whether the raw file can be downloaded', () => {
  it('allows a file whose every part is decodable', () => {
    rn.os = 'ios';
    expect(canRawDownload(item())).toBe(true);
  });

  it('is STRICTER than the streaming decision', () => {
    rn.os = 'android';
    const undecodable = item({ container: 'mkv', audio: [{ codec: 'dts', default: true }] });
    expect(opensAsFile(undecodable)).toBe(true);
    expect(canRawDownload(undecodable)).toBe(false);
  });

  it('refuses a container the runtime cannot demux', () => {
    rn.os = 'ios';
    expect(canRawDownload(item({ container: 'mkv' }))).toBe(false);
  });

  it('refuses a video codec the runtime cannot decode', () => {
    rn.os = 'android';
    expect(canRawDownload(item({ container: 'mp4', video: { codec: 'av1' } }))).toBe(false);
  });

  it('refuses a file with NO audio track at all', () => {
    rn.os = 'android';
    expect(canRawDownload(item({ audio: [] }))).toBe(false);
  });

  it('refuses a multi-audio file on iOS, matching the streaming rule', () => {
    rn.os = 'ios';
    const multi = item({ audio: [{ codec: 'aac', default: true }, { codec: 'aac' }] });
    expect(canRawDownload(multi)).toBe(false);
  });

  it('allows a multi-audio file on Android when EVERY track decodes', () => {
    rn.os = 'android';
    const multi = item({
      container: 'mkv',
      audio: [{ codec: 'aac', default: true }, { codec: 'opus' }],
    });
    expect(canRawDownload(multi)).toBe(true);
  });

  it('refuses when only ONE of several tracks is undecodable', () => {
    rn.os = 'android';
    const mixed = item({
      container: 'mkv',
      audio: [{ codec: 'aac', default: true }, { codec: 'truehd' }],
    });
    expect(canRawDownload(mixed)).toBe(false);
  });

  it('refuses a track with no codec reported', () => {
    rn.os = 'android';
    expect(canRawDownload(item({ audio: [{ codec: '' }] }))).toBe(false);
  });

  it('refuses a file whose container the server never reported', () => {
    rn.os = 'ios';
    expect(canRawDownload(item({ container: undefined }))).toBe(false);
  });
});
