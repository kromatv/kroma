import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  callBrowser,
  FakePeer,
  FakeSpeaker,
  only,
} from '#web/shared/lib/call/browser-call.fixture';
import { BrowserConnection } from '#web/shared/lib/call/browser-connection';
import { openMicrophone } from '#web/shared/lib/call/browser-voice';

const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }];

const PATH = {
  candidate: 'candidate:1 1 udp 1 192.0.2.1 5000 typ host',
  sdpMid: '0',
  sdpMLineIndex: 0,
};

function connected() {
  callBrowser();
  const connection = new BrowserConnection(STUN);
  const events = { path: vi.fn(), failed: vi.fn() };
  connection.on(events);
  return {
    connection,
    events,
    peer: only(FakePeer.made, 'peer connection'),
    speaker: only(FakeSpeaker.made, 'audio element'),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('BrowserConnection', () => {
  it('finds its way through the servers it was given', () => {
    const { peer } = connected();

    expect(peer.config).toEqual({ iceServers: STUN });
  });

  it('asks for the other side voice when it listens', async () => {
    const { connection, peer } = connected();

    const sdp = await connection.offer();

    expect(sdp).toBe('v=0 offer');
    expect(peer.transceivers).toEqual([['audio', { direction: 'recvonly' }]]);
    expect(peer.setLocalDescription.mock.calls).toEqual([[{ type: 'offer', sdp: 'v=0 offer' }]]);
  });

  it('answers a listener with the voice it sends', async () => {
    const { connection, peer } = connected();
    const voice = await openMicrophone();
    if (typeof voice === 'string') {
      throw new Error(voice);
    }

    const sdp = await connection.answer('v=0 offer', voice);

    expect(sdp).toBe('v=0 answer');
    expect(peer.added).toHaveLength(1);
    expect(peer.setRemoteDescription.mock.calls).toEqual([[{ type: 'offer', sdp: 'v=0 offer' }]]);
    expect(peer.setLocalDescription.mock.calls).toEqual([[{ type: 'answer', sdp: 'v=0 answer' }]]);
  });

  it('sends nothing with a voice another platform recorded', async () => {
    const { connection, peer } = connected();

    await connection.answer('v=0 offer', { level: () => 0, stop: () => undefined });

    expect(peer.added).toEqual([]);
  });

  it('takes the talker answer', async () => {
    const { connection, peer } = connected();

    await connection.accept('v=0 answer');

    expect(peer.setRemoteDescription.mock.calls).toEqual([[{ type: 'answer', sdp: 'v=0 answer' }]]);
  });

  it('tries each path the other side found', async () => {
    const { connection, peer } = connected();

    await connection.path(PATH);

    expect(peer.addIceCandidate.mock.calls).toEqual([[PATH]]);
  });

  it('passes on each path it finds', () => {
    const { events, peer } = connected();

    peer.fire('icecandidate', { candidate: { ...PATH, usernameFragment: 'u1' } });

    expect(events.path).toHaveBeenCalledWith({ ...PATH, usernameFragment: 'u1' });
  });

  it('says when it found its last path', () => {
    const { events, peer } = connected();

    peer.fire('icecandidate', { candidate: null });

    expect(events.path).toHaveBeenCalledWith(null);
  });

  it('says when it failed for good', () => {
    const { events, peer } = connected();
    peer.connectionState = 'failed';

    peer.fire('connectionstatechange');

    expect(events.failed).toHaveBeenCalledOnce();
  });

  it('keeps quiet while it still connects', () => {
    const { events, peer } = connected();
    peer.connectionState = 'connecting';

    peer.fire('connectionstatechange');

    expect(events.failed).not.toHaveBeenCalled();
  });

  it('plays the voice it brings', () => {
    const { peer, speaker } = connected();
    const stream = { id: 'voice' };

    peer.fire('track', { streams: [stream] });

    expect(speaker.srcObject).toBe(stream);
    expect(speaker.play).toHaveBeenCalledOnce();
  });

  it('plays nothing for a track that came with no stream', () => {
    const { peer, speaker } = connected();

    peer.fire('track', { streams: [] });

    expect(speaker.srcObject).toBeNull();
  });

  it('stops playing once it closes', () => {
    const { connection, peer, speaker } = connected();
    peer.fire('track', { streams: [{ id: 'voice' }] });

    connection.close();

    expect(peer.closed).toBe(true);
    expect(speaker.pause).toHaveBeenCalledOnce();
    expect(speaker.srcObject).toBeNull();
  });
});
