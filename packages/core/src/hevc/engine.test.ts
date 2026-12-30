import { describe, expect, it } from 'vitest';
import { canDirectPlay } from './directplay';
import { makeItem, track, UNPROBED } from './directplay.fixture';
import { decodableAudioCodecs } from './capabilities';
import {
  avplayDirectPlayable,
  nativeDirectPlayable,
  nativeHlsCaps,
  type PlayEnv,
  selectEngine,
} from './engine';
import { COMPUTER_TV_CAPS, MSE_CAPS, NATIVE_TV_CAPS, SAFARI_CAPS } from './runtime-caps';

const aacMp4 = (videoCodec: string) =>
  makeItem({
    container: 'mp4',
    videoCodec,
    audio: [track({ index: 0, codec: 'aac', channels: 2, default: true })],
  });

describe('nativeHlsCaps', () => {
  it.each([
    { os: 'tizen', sound: ['aac', 'ac3', 'eac3', 'mp3'] },
    { os: 'webos', sound: ['aac', 'ac3', 'eac3', 'mp3'] },
    { os: 'android', sound: ['aac', 'ac3', 'eac3', 'flac', 'opus', 'mp3', 'vorbis'] },
    { os: 'ios', sound: ['aac', 'ac3', 'eac3', 'flac', 'opus', 'mp3', 'vorbis'] },
  ] as const)('asks for DTS and TrueHD as AAC on $os', ({ os, sound }) => {
    const caps = nativeHlsCaps(os, NATIVE_TV_CAPS);

    expect(decodableAudioCodecs(caps)).toEqual(sound);
    expect(caps).toEqual({ ...NATIVE_TV_CAPS, audio: caps.audio });
  });

  it.each(['linux', 'macos', 'windows'] as const)(
    'asks for every sound as it is on %s, whose player decodes them all',
    (os) => {
      expect(nativeHlsCaps(os, COMPUTER_TV_CAPS)).toBe(COMPUTER_TV_CAPS);
    },
  );
});

describe('nativeDirectPlayable', () => {
  it('opens the QuickTime family on both, but Matroska only on Media3', () => {
    const mkv = makeItem({
      container: 'mkv',
      videoCodec: 'hevc',
      audio: [track({ index: 0, codec: 'dts', channels: 6 })],
    });
    expect(nativeDirectPlayable(mkv, 'ios')).toBe(false);
    expect(nativeDirectPlayable(mkv, 'android')).toBe(true);
    const mp4 = makeItem({ container: 'MP4', videoCodec: 'h264', audio: [] });
    expect(nativeDirectPlayable(mp4, 'ios')).toBe(true);
    expect(nativeDirectPlayable(mp4, 'android')).toBe(true);
  });

  it('opens Matroska on a samsung set, as its own player does', () => {
    const mkv = makeItem({ container: 'mkv', videoCodec: 'hevc', audio: [] });
    expect(nativeDirectPlayable(mkv, 'tizen')).toBe(true);
  });

  it('opens Matroska and MPEG-TS on an lg set, and leaves WebM to the remux', () => {
    const mkv = makeItem({ container: 'mkv', videoCodec: 'hevc', audio: [] });
    const ts = makeItem({ container: 'ts', videoCodec: 'h264', audio: [] });
    const webm = makeItem({ container: 'webm', videoCodec: 'h264', audio: [] });
    expect(nativeDirectPlayable(mkv, 'webos')).toBe(true);
    expect(nativeDirectPlayable(ts, 'webos')).toBe(true);
    expect(nativeDirectPlayable(webm, 'webos')).toBe(false);
  });

  it('opens an AV1 file on the television that says it plays one', () => {
    const av1 = makeItem({ container: 'mkv', videoCodec: 'av1', audio: [] });

    const opened = (['tizen', 'webos'] as const).map((os) =>
      nativeDirectPlayable(av1, os, { av1: true }),
    );

    expect(opened).toEqual([true, true]);
    expect(nativeDirectPlayable(av1, 'tizen', { av1: false })).toBe(false);
    expect(avplayDirectPlayable(av1, { av1: true })).toBe(true);
  });

  it.each(['linux', 'macos', 'windows'] as const)(
    'opens on %s what the player inside the app reads',
    (os) => {
      const sound = [track({ index: 0, codec: 'truehd', channels: 8, default: true })];
      const files = [
        makeItem({ container: 'mkv', videoCodec: 'av1', audio: sound }),
        makeItem({ container: 'avi', videoCodec: 'h264', audio: [] }),
        makeItem({ container: 'webm', videoCodec: 'vp9', audio: [] }),
      ];

      expect(files.map((file) => nativeDirectPlayable(file, os))).toEqual([true, true, true]);
    },
  );

  it('leaves to the server a Dolby Vision film with no other picture, on a computer', () => {
    const film = makeItem({
      container: 'mkv',
      videoCodec: 'hevc',
      audio: [],
      hdrFormat: 'dolbyVision',
      dolbyVisionProfile: 5,
    });

    expect(nativeDirectPlayable(film, 'linux')).toBe(false);
    expect(nativeDirectPlayable(film, 'windows')).toBe(false);
  });

  it('refuses AV1 where nothing says it plays, whatever the container', () => {
    const av1 = makeItem({ container: 'mp4', videoCodec: 'av1', audio: [] });
    expect(nativeDirectPlayable(av1, 'ios')).toBe(false);
    expect(nativeDirectPlayable(av1, 'android')).toBe(false);
  });

  it('refuses an item whose container was never probed', () => {
    expect(nativeDirectPlayable(UNPROBED, 'ios')).toBe(false);
    expect(nativeDirectPlayable(UNPROBED, 'android')).toBe(false);
    expect(avplayDirectPlayable(UNPROBED)).toBe(false);
  });
});

const WEB_CHROME: PlayEnv = { platform: 'web', safari: false };
const WEB_SAFARI: PlayEnv = { platform: 'web', safari: true };
const TIZEN: PlayEnv = { platform: 'tizen', safari: false };
const WEBOS: PlayEnv = { platform: 'webos', safari: false };
const DESKTOP: PlayEnv = { platform: 'desktop', safari: false };

describe('selectEngine', () => {
  it('routes a plain h264 + aac single-audio mp4 to direct-play on Chrome', () => {
    const item = makeItem({
      container: 'mp4',
      videoCodec: 'h264',
      audio: [track({ index: 0, codec: 'aac', channels: 2, default: true })],
    });
    expect(selectEngine(item, WEB_CHROME)).toEqual({ kind: 'direct', aacMaster: false });
  });

  it('routes an MKV to web-mse (not direct) on Chrome', () => {
    const item = makeItem({
      container: 'mkv',
      videoCodec: 'h264',
      audio: [track({ index: 0, codec: 'aac', channels: 6, default: true })],
    });
    expect(selectEngine(item, WEB_CHROME).kind).toBe('web-mse');
  });

  it('direct-plays an HEVC mp4 on Chrome when the engine caps decode HEVC', () => {
    const item = makeItem({
      container: 'mp4',
      videoCodec: 'hevc',
      audio: [track({ index: 0, codec: 'aac', channels: 2, default: true })],
    });
    expect(selectEngine(item, WEB_CHROME)).toEqual({ kind: 'direct', aacMaster: false });
  });

  describe('far from the server', () => {
    it('streams a file the browser could open, which asks the server less', () => {
      const chrome = { ...WEB_CHROME, far: true };

      expect(selectEngine(aacMp4('h264'), chrome)).toEqual({ kind: 'web-mse', aacMaster: false });
    });

    it('opens the file where the server would encode its picture for the stream', () => {
      const eightBits: PlayEnv = {
        platform: 'web',
        safari: false,
        runtimeCaps: { ...MSE_CAPS, hevc: true, hevc10bit: false },
        far: true,
      };

      expect(selectEngine(aacMp4('hevc'), eightBits).kind).toBe('direct');
    });

    it('opens the file on Safari, whose own player reads the stream', () => {
      expect(selectEngine(aacMp4('h264'), { ...WEB_SAFARI, far: true }).kind).toBe('direct');
    });
  });

  it('keeps HEVC off direct-play when the runtime probes NO HEVC decode', () => {
    const item = makeItem({
      container: 'mp4',
      videoCodec: 'hevc',
      audio: [track({ index: 0, codec: 'aac', channels: 2, default: true })],
    });
    const noHevc: PlayEnv = {
      platform: 'web',
      safari: false,
      runtimeCaps: { ...MSE_CAPS, hevc: false, hevc10bit: false },
    };
    expect(selectEngine(item, noHevc)).toEqual({ kind: 'web-mse', aacMaster: false });
  });

  it('avplayDirectPlayable: HEVC+DTS MKV yes, AV1 no, unknown container no', () => {
    const mkv = makeItem({
      container: 'mkv',
      videoCodec: 'hevc',
      audio: [track({ index: 0, codec: 'dts', channels: 6, default: true })],
    });
    expect(avplayDirectPlayable(mkv)).toBe(true);
    const av1 = makeItem({
      container: 'mkv',
      videoCodec: 'av1',
      audio: [track({ index: 0, codec: 'aac', channels: 2, default: true })],
    });
    expect(avplayDirectPlayable(av1)).toBe(false);
    const iso = makeItem({
      container: 'iso',
      videoCodec: 'h264',
      audio: [track({ index: 0, codec: 'aac', channels: 2, default: true })],
    });
    expect(avplayDirectPlayable(iso)).toBe(false);
  });

  it('direct-plays HEVC + aac mp4 on Safari (native HEVC decode)', () => {
    const item = makeItem({
      container: 'mp4',
      videoCodec: 'hevc',
      audio: [track({ index: 0, codec: 'aac', channels: 2, default: true })],
    });
    expect(selectEngine(item, WEB_SAFARI)).toEqual({ kind: 'direct', aacMaster: false });
  });

  it('Safari cannot decode AV1 (no software decoder; HW is M3+ only)', () => {
    const av1 = makeItem({
      container: 'mkv',
      videoCodec: 'av1',
      audio: [track({ index: 0, codec: 'aac', channels: 2, default: true })],
    });
    expect(canDirectPlay(av1, MSE_CAPS).canDirectPlay).toBe(true);
    const verdict = canDirectPlay(av1, SAFARI_CAPS);
    expect(verdict.canDirectPlay).toBe(false);
    expect(verdict.messageKey).toBe('player.av1Unsupported');
  });

  it('HEVC + EAC3 (2 audio): tizen native (no aac), web-mse + aac, webos + aac', () => {
    const item = makeItem({
      container: 'mp4',
      videoCodec: 'hevc',
      audio: [
        track({ index: 0, codec: 'eac3', language: 'en', channels: 6, default: true }),
        track({ index: 1, codec: 'eac3', language: 'fr', channels: 6 }),
      ],
    });
    expect(selectEngine(item, TIZEN)).toEqual({ kind: 'tizen-avplay', aacMaster: false });
    expect(selectEngine(item, WEB_CHROME)).toEqual({ kind: 'web-mse', aacMaster: true });
    expect(selectEngine(item, WEBOS)).toEqual({ kind: 'webos', aacMaster: true });
    expect(selectEngine(item, DESKTOP)).toEqual({ kind: 'desktop-mpv', aacMaster: false });
  });

  it('legacy webOS (nativeHls): the master is handed to the native pipeline, stream-copied', () => {
    const item = makeItem({
      container: 'mkv',
      videoCodec: 'hevc',
      audio: [
        track({ index: 0, codec: 'eac3', language: 'en', channels: 6, default: true }),
        track({ index: 1, codec: 'eac3', language: 'fr', channels: 6 }),
      ],
    });
    // Chromium under 99 has no HEVC in MSE, but the TV pipeline decodes the HLS master itself.
    expect(selectEngine(item, { ...WEBOS, nativeHls: true })).toEqual({
      kind: 'webos',
      aacMaster: false,
    });
  });

  it('always routes the Steam Deck to desktop-mpv (even a plain mp4)', () => {
    const item = makeItem({
      container: 'mp4',
      videoCodec: 'h264',
      audio: [track({ index: 0, codec: 'aac', channels: 2, default: true })],
    });
    expect(selectEngine(item, DESKTOP)).toEqual({ kind: 'desktop-mpv', aacMaster: false });
  });

  it('direct-plays a single-audio mp4 even when no track is flagged default', () => {
    const item = makeItem({
      container: 'mp4',
      videoCodec: 'h264',
      audio: [track({ index: 0, codec: 'aac', channels: 2 })],
    });
    expect(selectEngine(item, WEB_CHROME)).toEqual({ kind: 'direct', aacMaster: false });
  });

  it('keeps an mp4 off direct-play when its one audio track does not decode in the browser', () => {
    const item = makeItem({
      container: 'mp4',
      videoCodec: 'h264',
      audio: [track({ index: 0, codec: 'dts', channels: 6 })],
    });
    expect(selectEngine(item, WEB_CHROME)).toEqual({ kind: 'web-mse', aacMaster: true });
  });

  it('copies the sound a browser plays, whatever another language needs', () => {
    const item = makeItem({
      container: 'mkv',
      videoCodec: 'h264',
      audio: [
        track({ index: 0, codec: 'dts', channels: 6 }),
        track({ index: 1, codec: 'aac', channels: 2 }),
      ],
    });
    expect(selectEngine(item, WEB_CHROME, 0)).toEqual({ kind: 'web-mse', aacMaster: true });
    expect(selectEngine(item, WEB_CHROME, 1)).toEqual({ kind: 'web-mse', aacMaster: false });
  });

  it('routes an item with no probed container to the MSE master', () => {
    expect(selectEngine(UNPROBED, WEB_CHROME)).toEqual({ kind: 'web-mse', aacMaster: true });
  });

  it('direct-plays a plain mp4 on webOS, but always reports tizen-avplay on Tizen', () => {
    const item = makeItem({
      container: 'mp4',
      videoCodec: 'h264',
      audio: [track({ index: 0, codec: 'aac', channels: 2, default: true })],
    });
    expect(selectEngine(item, WEBOS)).toEqual({ kind: 'direct', aacMaster: false });
    expect(selectEngine(item, TIZEN)).toEqual({ kind: 'tizen-avplay', aacMaster: false });
  });
});
