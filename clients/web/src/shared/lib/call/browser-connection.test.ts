import type { CallSending } from '@kromatv/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BrowserPeer,
  callBrowser,
  FakeSpeaker,
  FakeStream,
  FakeTrack,
  only,
} from '#web/shared/lib/call/browser-call.fixture';
import { BrowserPicture, openCamera } from '#web/shared/lib/call/browser-camera';
import { BrowserConnection } from '#web/shared/lib/call/browser-connection';
import { openMicrophone } from '#web/shared/lib/call/browser-voice';

const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }];
const NOTHING = () => undefined;

function connected(getUserMedia?: Parameters<typeof callBrowser>[0]) {
  callBrowser(getUserMedia);
  const connection = new BrowserConnection(STUN);
  const events = { path: vi.fn(), state: vi.fn(), face: vi.fn() };
  connection.on(events);
  return {
    connection,
    events,
    peer: only(BrowserPeer.made, 'peer connection'),
    speaker: only(FakeSpeaker.made, 'audio element'),
  };
}

function open<T extends object>(opened: T | string): T {
  if (typeof opened === 'string') {
    throw new TypeError(opened);
  }
  return opened;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('BrowserConnection', () => {
  it('sends the voice and the face over one path, found through the servers it was given', () => {
    const { peer } = connected();

    expect(peer.config).toEqual({ iceServers: STUN, bundlePolicy: 'max-bundle' });
  });

  it('answers a listener with the voice and the face the browser records', async () => {
    const voice = new FakeTrack('audio');
    const face = new FakeTrack('video');
    const recorded = vi.fn(() => Promise.resolve(new FakeStream([voice])));
    recorded.mockResolvedValueOnce(new FakeStream([face]));
    const { connection, peer } = connected(recorded);
    const camera = open(await openCamera(NOTHING));
    const sending: CallSending = { camera, voice: open(await openMicrophone(NOTHING)) };

    const sdp = await connection.answer('v=0 offer', sending);

    expect(sdp).toBe('v=0 answer');
    expect(peer.sends('audio').track).toBe(voice);
    expect(peer.sends('video').track).toBe(face);
  });

  it('sends nothing another platform recorded', async () => {
    const { connection, peer } = connected();
    const camera = { picture: { id: 'elsewhere' }, stop: NOTHING };

    await connection.answer('v=0 offer', { voice: { level: () => 0, stop: NOTHING }, camera });

    expect(peer.sends('audio').track).toBeNull();
    expect(peer.sends('video').track).toBeNull();
  });

  it('plays the voice it brings', () => {
    const { peer, speaker } = connected();
    const track = new FakeTrack('audio');

    peer.fire('track', { track });

    expect(speaker.srcObject).toEqual(new FakeStream([track]));
    expect(speaker.play).toHaveBeenCalledOnce();
  });

  it('hands over the face it brings, and plays nothing for it', () => {
    const { events, peer, speaker } = connected();

    peer.fire('track', { track: new FakeTrack('video') });

    expect(events.face).toHaveBeenCalledWith(expect.any(BrowserPicture));
    expect(speaker.play).not.toHaveBeenCalled();
  });

  it('stops playing once it closes', () => {
    const { connection, peer, speaker } = connected();
    peer.fire('track', { track: new FakeTrack('audio') });

    connection.close();

    expect(peer.closed).toBe(true);
    expect(speaker.pause).toHaveBeenCalledOnce();
    expect(speaker.srcObject).toBeNull();
  });
});
