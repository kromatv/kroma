import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openNativeMicrophone, NativeVoice, type VoiceSender } from './native-voice';

const webrtc = vi.hoisted(() => ({ getUserMedia: vi.fn() }));

vi.mock('@livekit/react-native-webrtc', () => ({ mediaDevices: webrtc }));

const lost = vi.fn();

function recorded(tracks = [{ stop: vi.fn(), addEventListener: vi.fn() }]) {
  const stream = { getAudioTracks: () => tracks, getTracks: () => tracks };
  webrtc.getUserMedia.mockResolvedValue(stream);
  return stream;
}

function refused(name: string): void {
  webrtc.getUserMedia.mockRejectedValue({ name, message: 'Permission denied' });
}

async function opened(): Promise<NativeVoice> {
  const voice = await openNativeMicrophone(lost);
  if (!(voice instanceof NativeVoice)) {
    throw new Error('the microphone did not open');
  }
  return voice;
}

function loud(level: number): Map<string, unknown> {
  return new Map<string, unknown>([
    ['RTCOutboundRTPAudioStream_1', { type: 'outbound-rtp', kind: 'audio' }],
    ['RTCAudioSource_1', { type: 'media-source', kind: 'audio', audioLevel: level }],
  ]);
}

function sender(...reports: unknown[]): VoiceSender & { getStats: ReturnType<typeof vi.fn> } {
  const getStats = vi.fn(() => Promise.resolve(reports.at(-1)));
  reports.forEach((report) => getStats.mockResolvedValueOnce(report));
  return { getStats };
}

function waiting(): { sender: VoiceSender; land: (report: unknown) => void } {
  const asked: ((report: unknown) => void)[] = [];
  const report = new Promise<unknown>((resolve) => asked.push(resolve));
  return { sender: { getStats: () => report }, land: (given) => asked[0]?.(given) };
}

const tick = () => vi.advanceTimersByTimeAsync(100);

describe('openNativeMicrophone', () => {
  it('asks the phone for the voice alone', async () => {
    recorded();

    await openNativeMicrophone(lost);

    expect(webrtc.getUserMedia).toHaveBeenCalledWith({ audio: true });
  });

  it('gives the voice the phone recorded', async () => {
    const stream = recorded();

    const voice = await opened();

    expect(voice.stream).toBe(stream);
    expect(voice.track).toBe(stream.getAudioTracks()[0]);
  });

  it('says when the phone takes the microphone back', async () => {
    const stream = recorded();

    await opened();

    expect(stream.getTracks()[0]?.addEventListener).toHaveBeenCalledWith('ended', lost);
  });

  it('says the phone has no microphone when the recording holds no voice', async () => {
    recorded([]);

    expect(await openNativeMicrophone(lost)).toBe('missing');
  });

  it('says the device settings keep the microphone from the app after a no', async () => {
    refused('SecurityError');

    expect(await openNativeMicrophone(lost)).toBe('settings');
  });

  it('says the phone has no microphone when none is found', async () => {
    refused('NotFoundError');

    expect(await openNativeMicrophone(lost)).toBe('missing');
  });
});

describe('NativeVoice', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is silent before anyone sends it', async () => {
    recorded();
    const voice = await opened();

    await tick();

    expect(voice.level()).toBe(0);
  });

  it('reads how loud it is from the connection that sends it', async () => {
    recorded();
    const voice = await opened();

    voice.sentBy(sender(loud(0.3)));
    await tick();

    expect(voice.level()).toBe(0.3);
  });

  it('reads its level ten times a second, from one connection only', async () => {
    recorded();
    const voice = await opened();
    const first = sender(loud(0.3));
    const second = sender(loud(0.6));
    voice.sentBy(first);
    voice.sentBy(second);

    await vi.advanceTimersByTimeAsync(300);

    expect(first.getStats).toHaveBeenCalledTimes(3);
    expect(second.getStats).not.toHaveBeenCalled();
  });

  it('keeps the last level when a read carries none', async () => {
    recorded();
    const voice = await opened();
    voice.sentBy(sender(loud(0.3), new Map(), 'no report'));

    await vi.advanceTimersByTimeAsync(300);

    expect(voice.level()).toBe(0.3);
  });

  it('keeps the last level when a read fails', async () => {
    recorded();
    const voice = await opened();
    const reading = sender(loud(0.3));
    voice.sentBy(reading);
    await tick();
    reading.getStats.mockRejectedValue(new Error('closed'));

    await tick();

    expect(voice.level()).toBe(0.3);
  });

  it('goes on reading while another connection still sends it', async () => {
    recorded();
    const voice = await opened();
    const leaving = sender(loud(0.3));
    voice.sentBy(leaving);
    voice.sentBy(sender(loud(0.6)));

    voice.unsentBy(leaving);
    await tick();

    expect(voice.level()).toBe(0.6);
  });

  it('falls silent once no connection sends it', async () => {
    recorded();
    const voice = await opened();
    const reading = sender(loud(0.3));
    voice.sentBy(reading);
    await tick();

    voice.unsentBy(reading);
    await tick();

    expect(voice.level()).toBe(0);
    expect(reading.getStats).toHaveBeenCalledTimes(1);
  });

  it('drops a read that lands after it fell silent', async () => {
    recorded();
    const voice = await opened();
    const late = waiting();
    voice.sentBy(late.sender);
    await tick();

    voice.unsentBy(late.sender);
    late.land(loud(0.3));
    await tick();

    expect(voice.level()).toBe(0);
  });

  it('closes the microphone and falls silent when stopped', async () => {
    const stream = recorded();
    const voice = await opened();
    voice.sentBy(sender(loud(0.3)));
    await tick();

    voice.stop();

    expect(voice.level()).toBe(0);
    expect(stream.getTracks()[0]?.stop).toHaveBeenCalled();
  });
});
