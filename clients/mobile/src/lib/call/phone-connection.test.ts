import { describe, expect, it, vi } from 'vitest';
import { PhoneConnection } from '#mobile/lib/call/phone-connection';
import { PhoneVoice } from '#mobile/lib/call/phone-voice';

const peer = vi.hoisted(() => ({
  opened: vi.fn(),
  sender: { getStats: vi.fn(() => Promise.resolve(new Map())) },
  addTrack: vi.fn(),
  setRemoteDescription: vi.fn(() => Promise.resolve()),
  setLocalDescription: vi.fn(() => Promise.resolve()),
  createAnswer: vi.fn(() => Promise.resolve({ type: 'answer', sdp: 'v=0 answer' })),
  close: vi.fn(),
}));

function FakePeerConnection(config: unknown) {
  peer.opened(config);
  peer.addTrack.mockReturnValue(peer.sender);
  return peer;
}

vi.mock('@livekit/react-native-webrtc', () => ({
  mediaDevices: {},
  RTCPeerConnection: FakePeerConnection,
}));

const SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }];

function phoneVoice(): PhoneVoice {
  const track = { stop: vi.fn() };
  const stream = { getAudioTracks: () => [track], getTracks: () => [track] };
  return Reflect.construct(PhoneVoice, [stream, track]);
}

describe('PhoneConnection', () => {
  it('opens through the servers the room was given', () => {
    const connection = new PhoneConnection(SERVERS);

    expect(connection).toBeInstanceOf(PhoneConnection);
    expect(peer.opened).toHaveBeenCalledWith({ iceServers: SERVERS });
  });

  it('sends the voice it answers with', async () => {
    const voice = phoneVoice();
    const connection = new PhoneConnection(SERVERS);

    expect(await connection.answer('v=0 offer', voice)).toBe('v=0 answer');
    expect(peer.addTrack).toHaveBeenCalledWith(voice.track, voice.stream);
  });

  it('reads the level of that voice from what sends it', async () => {
    const voice = phoneVoice();
    const reading = vi.spyOn(voice, 'sentBy');

    await new PhoneConnection(SERVERS).answer('v=0 offer', voice);

    expect(reading).toHaveBeenCalledWith(peer.sender);
  });

  it('stops reading that level once it closes', async () => {
    const voice = phoneVoice();
    const stopped = vi.spyOn(voice, 'unsentBy');
    const connection = new PhoneConnection(SERVERS);
    await connection.answer('v=0 offer', voice);

    connection.close();
    connection.close();

    expect(stopped).toHaveBeenCalledOnce();
    expect(stopped).toHaveBeenCalledWith(peer.sender);
    expect(peer.close).toHaveBeenCalled();
  });

  it('sends nothing for a voice the phone did not record', async () => {
    const connection = new PhoneConnection(SERVERS);

    await connection.answer('v=0 offer', { level: () => 0, stop: vi.fn() });

    expect(peer.addTrack).not.toHaveBeenCalled();
  });
});
