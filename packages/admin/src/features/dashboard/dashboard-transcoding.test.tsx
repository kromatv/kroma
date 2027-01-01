import { ItemId } from '@kromatv/client/media';
import type { LiveTranscode, Transcodes } from '@kromatv/client/admin';
import { I18nProvider } from '@kromatv/ui';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TranscodingSection } from '#admin/features/dashboard/dashboard-transcoding.component';

const LONG_TITLE =
  'The Extraordinarily Long Theatrical Title That Never Fits On One Dashboard Line';

const session = (fields: Partial<LiveTranscode> = {}): LiveTranscode => ({
  id: 'tc-1',
  itemId: ItemId.parse('it-1'),
  audioTrack: 0,
  video: 'h264-1080',
  audio: 'aac',
  transcodesVideo: true,
  transcodesAudio: true,
  accel: 'videotoolbox',
  effort: 'realtime',
  onTheCpu: false,
  anchorSecs: 450,
  startSecs: 442,
  startedAt: 0,
  speed: 1.8,
  fps: 48,
  frames: 1200,
  dropped: 0,
  outTimeMs: 456_000,
  segments: 2,
  bytes: 4_000_000,
  running: true,
  title: LONG_TITLE,
  cpu: 12,
  ...fields,
});

const APPLE_SILICON = { accel: 'videotoolbox', reason: 'Apple silicon', accelerated: true };

const NO_DEVICE = { accel: 'software', reason: '', accelerated: false };

function stageOn(hardware: Transcodes['hardware'], sessions: LiveTranscode[]) {
  const data: Transcodes = {
    hardware,
    sessions,
    encoding: sessions.length,
    cacheBytes: 0,
  };
  render(
    <I18nProvider locale="en">
      <TranscodingSection poll={{ data, failed: false, error: null }} />
    </I18nProvider>,
  );
}

function stage(...sessions: LiveTranscode[]) {
  stageOn(APPLE_SILICON, sessions);
}

describe('a transcode session card', () => {
  it('names the title it is cutting in full, leaving the line to clip it', () => {
    stage(session());

    expect(screen.getByText(LONG_TITLE)).toBeTruthy();
  });

  it('reads the stretch of film produced from the keyframe ffmpeg started on', () => {
    stage(session());

    expect(screen.getByText('7:22 to 7:36')).toBeTruthy();
  });

  it('starts the stretch at the seek point when the server does not say where ffmpeg started', () => {
    stage(session({ startSecs: null }));

    expect(screen.getByText('7:30 to 7:36')).toBeTruthy();
  });

  it.each([
    ['aac', 'AAC'],
    ['aac-night', 'AAC · night'],
    ['ac3', 'Dolby 5.1'],
    ['ac3-boost', 'Dolby 5.1 · boost'],
    ['aac6', 'AAC 5.1'],
  ])('writes the sound %s as %s', (audio, label) => {
    stage(session({ transcodesVideo: false, audio }));

    expect(screen.getByText(`Video copied · ${label}`)).toBeTruthy();
  });

  it('shows a dash until ffmpeg has reported a position', () => {
    stage(session({ outTimeMs: 0 }));

    expect(screen.getByText('-')).toBeTruthy();
  });

  it('shows a dash while the clock is still behind where ffmpeg started', () => {
    stage(session({ outTimeMs: 441_000 }));

    expect(screen.getByText('-')).toBeTruthy();
  });
});

describe('what makes a conversion', () => {
  it('names KV1, without the figures of a process it does not start', () => {
    stage(session({ engine: 'kv1', transcodesVideo: false, cpu: null, fps: 0 }));

    expect(screen.getByText('ENGINE')).toBeTruthy();
    expect(screen.getByText('KV1')).toBeTruthy();
    expect(screen.queryByText('FPS')).toBeNull();
    expect(screen.getByText('7:22 to 7:36')).toBeTruthy();
  });

  it('names ffmpeg, and no device where the picture is copied', () => {
    stageOn(NO_DEVICE, [session({ engine: 'ffmpeg', transcodesVideo: false })]);

    expect(screen.getByText('ffmpeg')).toBeTruthy();
    expect(screen.queryByText('VideoToolbox')).toBeNull();
    expect(screen.getByText('FPS')).toBeTruthy();
  });

  it('names the device beside the engine where the picture is made again', () => {
    stageOn(NO_DEVICE, [session({ engine: 'ffmpeg' })]);

    expect(screen.getByText('ffmpeg')).toBeTruthy();
    expect(screen.getByText('VideoToolbox')).toBeTruthy();
  });

  it('names nothing where an older server does not say', () => {
    stage(session());

    expect(screen.queryByText('ENGINE')).toBeNull();
  });
});

describe('a film the server has paused', () => {
  const PAUSED = { resting: 'unread', id: 'tc-2', title: 'Heat', speed: 2.8 } as const;
  const READY = { resting: 'beforePlay', id: 'tc-3', title: 'Ronin', speed: 0 } as const;

  it('says that its opening waits for Play, not that it is starting', () => {
    stage(session(READY));

    expect(screen.getByText('Ronin')).toBeTruthy();
    expect(screen.getByText('Opening prepared in advance, waiting for Play.')).toBeTruthy();
    expect(screen.queryByText('Starting')).toBeNull();
  });

  it('gives no speed for one whose viewer stopped', () => {
    stage(session(PAUSED));

    expect(screen.getByText('Paused until playback resumes.')).toBeTruthy();
    expect(screen.queryByText('2.80×')).toBeNull();
  });

  it('says that one far ahead of its player waits for it', () => {
    stage(session({ ...PAUSED, resting: 'farAhead' }));

    expect(screen.getByText('Paused, far enough ahead of playback.')).toBeTruthy();
  });

  it('leaves nothing being transcoded where every film is paused', () => {
    stage(session(PAUSED), session(READY));

    expect(screen.getByText('Nothing is being transcoded.')).toBeTruthy();
    expect(screen.getByText(/^0 sessions/)).toBeTruthy();
  });

  it('stands under the one at work, which keeps its card', () => {
    stage(session(READY), session());

    expect(screen.getByText('1.80×')).toBeTruthy();
    expect(screen.getByText(/^1 sessions/)).toBeTruthy();
    expect(screen.queryByText('Nothing is being transcoded.')).toBeNull();
    const [work, rest] = [screen.getByText(LONG_TITLE), screen.getByText('Ronin')];
    expect(work.compareDocumentPosition(rest)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('is named by its series and its episode', () => {
    stage(session({ ...READY, showTitle: 'Harry Potter', season: 1, episode: 2 }));

    expect(screen.getByText(/^Harry Potter · /)).toBeTruthy();
  });
});

describe('the encoder the host settled on', () => {
  it('names the processor rather than the software encoder id', () => {
    stageOn(NO_DEVICE, []);

    expect(screen.getByText('CPU')).toBeTruthy();
    expect(screen.queryByText('software')).toBeNull();
  });

  it('writes a hardware encoder under its maker name', () => {
    stage(session());

    expect(screen.getAllByText('VideoToolbox')).toHaveLength(2);
    expect(screen.queryByText('videotoolbox')).toBeNull();
  });

  it('writes an encoder it does not know as the server named it', () => {
    stageOn({ ...NO_DEVICE, accel: 'rkmpp' }, []);

    expect(screen.getByText('rkmpp')).toBeTruthy();
  });

  it('says which tier the processor encodes at', () => {
    stageOn(NO_DEVICE, [session({ accel: 'software', onTheCpu: true, effort: 'realtime' })]);

    expect(screen.getByText('CPU · real-time')).toBeTruthy();
  });
});
