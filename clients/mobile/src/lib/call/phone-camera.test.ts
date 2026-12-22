import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openPhoneCamera, PhoneCamera } from '#mobile/lib/call/phone-camera';

const phone = vi.hoisted(() => ({ getUserMedia: vi.fn() }));

vi.mock('@livekit/react-native-webrtc', () => ({ mediaDevices: phone }));

function recording() {
  const track = { stop: vi.fn(), addEventListener: vi.fn() };
  const stream = { id: 'mine', getVideoTracks: () => [track], release: vi.fn() };
  return { track, stream };
}

beforeEach(() => {
  phone.getUserMedia.mockReset();
});

describe('openPhoneCamera', () => {
  it('asks for the camera facing the person, at 30 frames a second', async () => {
    phone.getUserMedia.mockResolvedValue(recording().stream);

    await openPhoneCamera(vi.fn());

    expect(phone.getUserMedia).toHaveBeenCalledWith({
      video: { facingMode: 'user', width: 640, height: 480, frameRate: 30 },
    });
  });

  it('gives the face, for the person to see and for a connection to send', async () => {
    const { track, stream } = recording();
    phone.getUserMedia.mockResolvedValue(stream);

    const camera = await openPhoneCamera(vi.fn());

    expect(camera).toBeInstanceOf(PhoneCamera);
    expect(camera).toMatchObject({ track, picture: { id: 'mine', stream, track } });
  });

  it('turns the camera off when it stops, and lets it go', async () => {
    const { track, stream } = recording();
    phone.getUserMedia.mockResolvedValue(stream);
    const camera = await openPhoneCamera(vi.fn());

    if (typeof camera !== 'string') {
      camera.stop();
    }

    expect(track.stop).toHaveBeenCalledOnce();
    expect(stream.release).toHaveBeenCalledOnce();
  });

  it('says when the phone takes the camera back', async () => {
    const { track, stream } = recording();
    phone.getUserMedia.mockResolvedValue(stream);
    const lost = vi.fn();

    await openPhoneCamera(lost);

    expect(track.addEventListener).toHaveBeenCalledWith('ended', lost);
  });

  it('says there is none when the phone gives no picture', async () => {
    phone.getUserMedia.mockResolvedValue({ getVideoTracks: () => [] });

    expect(await openPhoneCamera(vi.fn())).toBe('missing');
  });

  it('points to the settings when the person or the phone said no', async () => {
    phone.getUserMedia.mockRejectedValue(new Error('denied'));

    expect(await openPhoneCamera(vi.fn())).toBe('settings');
  });
});
