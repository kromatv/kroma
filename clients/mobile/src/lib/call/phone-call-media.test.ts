import { beforeEach, describe, expect, it, vi } from 'vitest';
import { phoneCallMedia } from '#mobile/lib/call/phone-call-media';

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
vi.mock('#mobile/lib/call/phone-voice', () => ({ openPhoneMicrophone: device.microphone }));
vi.mock('#mobile/lib/call/phone-camera', () => ({ openPhoneCamera: device.camera }));
function FakeConnection(iceServers: unknown) {
  device.connected(iceServers);
}

vi.mock('#mobile/lib/call/phone-connection', () => ({ PhoneConnection: FakeConnection }));

const lost = vi.fn();
const SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }];

beforeEach(() => {
  device.OS = 'ios';
});

describe('phoneCallMedia', () => {
  it.each([
    ['granted', true],
    ['prompt', false],
  ])('for a microphone the phone calls %s says %s', async (state, allowed) => {
    device.query.mockResolvedValue(state);

    expect(await phoneCallMedia.allowed('microphone')).toBe(allowed);
    expect(device.query).toHaveBeenCalledWith({ name: 'microphone' });
  });

  it('opens the microphone of the phone', async () => {
    expect(await phoneCallMedia.microphone(lost)).toBe('missing');
    expect(device.microphone).toHaveBeenCalledWith(lost);
  });

  it('opens the camera of the phone', async () => {
    expect(await phoneCallMedia.camera(lost)).toBe('settings');
    expect(device.camera).toHaveBeenCalledWith(lost);
  });

  it('keeps the film on the speaker of an iPhone while it records', async () => {
    await phoneCallMedia.microphone(lost);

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
    await phoneCallMedia.microphone(lost);

    expect(device.setAdvancedDuckingEnabled).toHaveBeenCalledWith(true);
  });

  it('opens one connection with the servers the room was given', () => {
    phoneCallMedia.connect(SERVERS);

    expect(device.connected).toHaveBeenCalledWith(SERVERS);
    expect(device.setAdvancedDuckingEnabled).toHaveBeenCalledWith(true);
  });

  it('leaves the sound of any other phone to its system', async () => {
    device.OS = 'android';

    await phoneCallMedia.microphone(lost);
    phoneCallMedia.connect(SERVERS);

    expect(device.setAutomaticAudioSessionConfiguration).not.toHaveBeenCalled();
    expect(device.setAdvancedDuckingEnabled).not.toHaveBeenCalled();
  });
});
