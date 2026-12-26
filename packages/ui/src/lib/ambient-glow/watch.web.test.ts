// @vitest-environment jsdom

import type { AmbientFrame } from '@kromatv/core';
import { describe, expect, it, vi } from 'vitest';
import { GLOW_ZONES } from './glow-paint';
import { watchStageVideo } from './watch.web';

const sampler = vi.hoisted(() => ({ create: vi.fn(), read: vi.fn(), dispose: vi.fn() }));

vi.mock('./sampler.web', () => ({ createFrameSampler: sampler.create }));

const META: VideoFrameCallbackMetadata = {
  expectedDisplayTime: 0,
  height: 1080,
  mediaTime: 0,
  presentationTime: 0,
  presentedFrames: 1,
  width: 1920,
};

const RED: AmbientFrame = {
  width: 64,
  height: 72,
  data: new Uint8Array(64 * 72 * 4).map((_, i) => (i % 4 === 0 || i % 4 === 3 ? 255 : 0)),
};

function playingVideo() {
  const video = document.createElement('video');
  const callbacks: VideoFrameRequestCallback[] = [];
  const request = vi.fn((callback: VideoFrameRequestCallback) => {
    callbacks.push(callback);
    return callbacks.length;
  });
  const cancel = vi.fn();
  video.requestVideoFrameCallback = request;
  video.cancelVideoFrameCallback = cancel;
  const present = (now: number) => callbacks.at(-1)?.(now, META);
  return { video, present, request, cancel };
}

function watched(video: HTMLVideoElement) {
  const stage = document.createElement('div');
  stage.append(video);
  sampler.create.mockReturnValue({ read: sampler.read, dispose: sampler.dispose });
  const onState = vi.fn();
  const stop = watchStageVideo(stage, { intensity: 'high', everyMs: () => 50, onState });
  return { stage, onState, stop };
}

describe('watchStageVideo', () => {
  it('turns each frame shown into the colours of the zones', () => {
    const { video, present } = playingVideo();
    sampler.read.mockReturnValue(RED);
    const { onState } = watched(video);

    present(0);

    const [colors] = onState.mock.calls.map(([state]) => state.colors);
    expect(colors).toHaveLength(GLOW_ZONES.length);
    expect(colors[0][0]).toBeGreaterThan(0.5);
  });

  it('reads no more often than it is asked to', () => {
    const { video, present } = playingVideo();
    sampler.read.mockReturnValue(RED);
    vi.spyOn(performance, 'now').mockReturnValue(0);
    watched(video);

    present(0);
    present(20);
    present(60);

    expect(sampler.read).toHaveBeenCalledTimes(2);
  });

  it('reads less often on a device slow to read', () => {
    const { video, present } = playingVideo();
    sampler.read.mockReturnValue(RED);
    let clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => {
      clock += 25;
      return clock;
    });
    watched(video);

    present(0);
    present(60);
    present(260);

    expect(sampler.read).toHaveBeenCalledTimes(2);
  });

  it('waits for the video to have a frame', () => {
    const { video, present } = playingVideo();
    sampler.read.mockReturnValue(null);
    const { onState } = watched(video);

    present(0);

    expect(onState).not.toHaveBeenCalled();
  });

  it('reads nothing where the browser does not hand frames over', () => {
    const { onState } = watched(document.createElement('video'));

    expect(sampler.create).not.toHaveBeenCalled();
    expect(onState).not.toHaveBeenCalled();
  });

  it('gives up where the browser cannot read a video small', () => {
    const { video, request } = playingVideo();
    sampler.create.mockReturnValue(null);
    const stage = document.createElement('div');
    stage.append(video);

    watchStageVideo(stage, { intensity: 'high', everyMs: () => 50, onState: vi.fn() });

    expect(request).not.toHaveBeenCalled();
  });

  it('stops for good on a video the page may not read', () => {
    const { video, present, cancel } = playingVideo();
    sampler.read.mockImplementation(() => {
      throw new DOMException('tainted', 'SecurityError');
    });
    const { onState } = watched(video);

    present(0);

    expect(cancel).toHaveBeenCalled();
    expect(sampler.dispose).toHaveBeenCalled();
    expect(onState).not.toHaveBeenCalled();
  });

  it('moves to the next video when a new stream replaces it', async () => {
    const first = playingVideo();
    const { stage } = watched(first.video);
    const next = playingVideo();

    stage.replaceChildren(next.video);
    await Promise.resolve();

    expect(first.cancel).toHaveBeenCalled();
    expect(next.request).toHaveBeenCalled();
  });

  it('lets go of a video the stage no longer holds, and waits for the next', async () => {
    const first = playingVideo();
    const { stage } = watched(first.video);

    stage.replaceChildren();
    await Promise.resolve();

    expect(first.cancel).toHaveBeenCalledOnce();
  });

  it('lets go of the video and the GPU once stopped', () => {
    const { video, cancel } = playingVideo();
    const { stop } = watched(video);

    stop();

    expect(cancel).toHaveBeenCalledWith(1);
    expect(sampler.dispose).toHaveBeenCalled();
  });
});
