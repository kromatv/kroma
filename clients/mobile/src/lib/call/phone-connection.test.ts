import type { CallSending } from '@kromatv/core';
import { FakePeer } from '@kromatv/core/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PhoneCamera } from '#mobile/lib/call/phone-camera';
import { PhoneConnection } from '#mobile/lib/call/phone-connection';
import { PhonePicture } from '#mobile/lib/call/phone-picture';
import { PhoneVoice } from '#mobile/lib/call/phone-voice';

const phone = vi.hoisted((): { opened: (config: unknown) => object } => ({ opened: () => ({}) }));

function PeerOfPhone(config: unknown) {
  return phone.opened(config);
}

function StreamOfPhone(tracks: unknown) {
  return { id: 'a stream', tracks };
}

vi.mock('@livekit/react-native-webrtc', () => ({
  mediaDevices: {},
  MediaStream: StreamOfPhone,
  RTCPeerConnection: PeerOfPhone,
}));

const device = vi.hoisted(() => ({ OS: 'android' }));

vi.mock('react-native', () => ({ Platform: device }));

const SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }];

function phoneVoice(): PhoneVoice {
  const track = { stop: vi.fn() };
  const stream = { getAudioTracks: () => [track], getTracks: () => [track] };
  return Reflect.construct(PhoneVoice, [stream, track]);
}

const alone = (voice: CallSending['voice']): CallSending => ({ voice, camera: null });

let peer = new FakePeer();

beforeEach(() => {
  device.OS = 'android';
  phone.opened = (config) => {
    peer = new FakePeer(config);
    return peer;
  };
});

describe('PhoneConnection', () => {
  it('opens through the servers the room was given', () => {
    const connection = new PhoneConnection(SERVERS);

    expect(connection).toBeInstanceOf(PhoneConnection);
    expect(peer.config).toEqual({ iceServers: SERVERS, bundlePolicy: 'max-bundle' });
  });

  it('sends the voice it answers with', async () => {
    const voice = phoneVoice();
    const connection = new PhoneConnection(SERVERS);

    expect(await connection.answer('v=0 offer', alone(voice))).toBe('v=0 answer');
    expect(peer.sends('audio').track).toBe(voice.track);
  });

  it('sends the face it answers with', async () => {
    const track = { stop: vi.fn() };
    const camera: PhoneCamera = Reflect.construct(PhoneCamera, [{ id: 'mine' }, track]);
    const connection = new PhoneConnection(SERVERS);

    await connection.answer('v=0 offer', { voice: null, camera });

    expect(peer.sends('video').track).toBe(track);
  });

  it.each([
    ['ios', 'm=video 9 UDP/TLS/RTP/SAVPF 102 96'],
    ['android', 'm=video 9 UDP/TLS/RTP/SAVPF 96 102'],
  ])('on %s sends the picture in the way that suits the phone', async (os, line) => {
    device.OS = os;
    const offer = 'm=video 9 UDP/TLS/RTP/SAVPF 96 102\r\na=rtpmap:102 H264/90000\r\n';

    await new PhoneConnection(SERVERS).answer(offer, alone(null));

    expect(peer.setRemoteDescription).toHaveBeenCalledWith({
      type: 'offer',
      sdp: expect.stringMatching(new RegExp(`^${line}\r\n`)),
    });
  });

  it('reads the level of that voice from what sends it, once', async () => {
    const voice = phoneVoice();
    const reading = vi.spyOn(voice, 'sentBy').mockReturnValue(undefined);
    const connection = new PhoneConnection(SERVERS);

    await connection.answer('v=0 offer', alone(voice));
    await connection.send(alone(voice));

    expect(reading.mock.calls).toEqual([[peer.sends('audio')]]);
  });

  it.each([
    ['the voice is off', (connection: PhoneConnection) => connection.send(alone(null))],
    ['it closes', async (connection: PhoneConnection) => connection.close()],
  ])('stops reading that level once %s', async (_when, ends) => {
    const voice = phoneVoice();
    vi.spyOn(voice, 'sentBy').mockReturnValue(undefined);
    const stopped = vi.spyOn(voice, 'unsentBy');
    const connection = new PhoneConnection(SERVERS);
    await connection.answer('v=0 offer', alone(voice));

    await ends(connection);
    connection.close();

    expect(stopped.mock.calls).toEqual([[peer.sends('audio')]]);
    expect(peer.closed).toBe(true);
  });

  it('sends nothing for a voice the phone did not record', async () => {
    const connection = new PhoneConnection(SERVERS);

    await connection.answer('v=0 offer', alone({ level: () => 0, stop: vi.fn() }));

    expect(peer.sends('audio').track).toBeNull();
  });

  it('lets the voice it brings play, and hands over the face', () => {
    const face = vi.fn();
    const voice = { kind: 'audio', enabled: false };
    const picture = { kind: 'video' };
    new PhoneConnection(SERVERS).on({ path: vi.fn(), state: vi.fn(), face });

    peer.fire('track', { track: voice });
    peer.fire('track', { track: picture });

    expect(voice.enabled).toBe(true);
    expect(face.mock.calls).toEqual([[expect.any(PhonePicture)]]);
    expect(face.mock.calls[0]?.[0]).toMatchObject({ id: 'a stream', track: picture });
  });
});
