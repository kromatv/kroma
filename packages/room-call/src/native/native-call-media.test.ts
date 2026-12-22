import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nativeCallMedia } from './native-call-media';

const device = vi.hoisted(() => ({
  OS: 'ios',
  setAutomaticAudioSessionConfiguration: vi.fn(),
  setAdvancedDuckingEnabled: vi.fn(),
  connected: vi.fn(),
  microphone: vi.fn(() => Promise.resolve('missing')),
  query: vi.fn(),
  camera: vi.fn(() => Promise.resolve('settings')),
}));

vi.mock('react-native', () => ({ Platform: device }));
vi.mock('@livekit/react-native-webrtc', () => ({
  AudioDeviceModule: device,
  permissions: { query: device.query },
}));
vi.mock('./native-voice', () => ({ openNativeMicrophone: device.microphone }));
vi.mock('./native-camera', () => ({ openNativeCamera: device.camera }));
function FakeConnection(iceServers: unknown) {
  device.connected(iceServers);
}

vi.mock('./native-connection', () => ({ NativeConnection: FakeConnection }));

const lost = vi.fn();
const SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }];

beforeEach(() => {
  device.OS = 'ios';
});

describe('nativeCallMedia', () => {
  it.each([
    ['granted', true],
    ['prompt', false],
  ])('for a microphone the phone calls %s says %s', async (state, allowed) => {
    device.query.mockResolvedValue(state);

    expect(await nativeCallMedia.allowed('microphone')).toBe(allowed);
    expect(device.query).toHaveBeenCalledWith({ name: 'microphone' });
  });

  it('opens the microphone of the phone', async () => {
    expect(await nativeCallMedia.microphone(lost)).toBe('missing');
    expect(device.microphone).toHaveBeenCalledWith(lost);
  });

  it('opens the camera of the phone', async () => {
    expect(await nativeCallMedia.camera(lost)).toBe('settings');
    expect(device.camera).toHaveBeenCalledWith(lost);
  });

  it('keeps the film on the speaker of an iPhone while it records', async () => {
    await nativeCallMedia.microphone(lost);

    expect(device.setAutomaticAudioSessionConfiguration).toHaveBeenCalledWith({
      recording: {
        audioCategory: 'playAndRecord',
        audioMode: 'voiceChat',
        audioCategoryOptions: ['allowBluetoothA2DP', 'allowAirPlay', 'defaultToSpeaker'],
      },
      playout: { audioCategory: 'playback', audioMode: 'moviePlayback', audioCategoryOptions: [] },
      deactivateOnStop: false,
    });
  });

  it('lets an iPhone lower the film only while someone talks', async () => {
    await nativeCallMedia.microphone(lost);

    expect(device.setAdvancedDuckingEnabled).toHaveBeenCalledWith(true);
  });

  it('opens one connection with the servers the room was given', () => {
    nativeCallMedia.connect(SERVERS);

    expect(device.connected).toHaveBeenCalledWith(SERVERS);
    expect(device.setAdvancedDuckingEnabled).toHaveBeenCalledWith(true);
  });

  it('leaves the sound of any other phone to its system', async () => {
    device.OS = 'android';

    await nativeCallMedia.microphone(lost);
    nativeCallMedia.connect(SERVERS);

    expect(device.setAutomaticAudioSessionConfiguration).not.toHaveBeenCalled();
    expect(device.setAdvancedDuckingEnabled).not.toHaveBeenCalled();
  });
});
