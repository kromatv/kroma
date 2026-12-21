import type { CallVoice, MicrophoneRefusal } from '@kromatv/core';

const LOUDNESS = 3;
const WINDOW = 512;
const NO_DEVICE = new Set(['NotFoundError', 'OverconstrainedError']);

const VOICE: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

/** The person's voice as the browser records it, with the echo of what the
 * page plays taken out: `track` and `stream` are what a connection sends, and
 * `level` how loud it is right now. */
export class BrowserVoice implements CallVoice {
  readonly stream: MediaStream;
  readonly track: MediaStreamTrack;
  private readonly context = new AudioContext();
  private readonly analyser: AnalyserNode;
  private readonly samples = new Float32Array(WINDOW);

  constructor(stream: MediaStream, track: MediaStreamTrack) {
    this.stream = stream;
    this.track = track;
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = WINDOW;
    this.context.createMediaStreamSource(stream).connect(this.analyser);
  }

  level = (): number => {
    this.analyser.getFloatTimeDomainData(this.samples);
    const power = this.samples.reduce((sum, sample) => sum + sample * sample, 0);
    return Math.min(1, Math.sqrt(power / WINDOW) * LOUDNESS);
  };

  stop = (): void => {
    this.stream.getTracks().forEach((track) => track.stop());
    this.context.close().catch(() => undefined);
  };
}

function refusal(error: unknown): MicrophoneRefusal {
  return error instanceof Error && NO_DEVICE.has(error.name) ? 'missing' : 'refused';
}

/** Opens the browser's microphone, or says why it did not: no secure address,
 * where the browser offers none, no microphone, or a no from the person or the
 * browser. */
export async function openMicrophone(): Promise<CallVoice | MicrophoneRefusal> {
  const devices: MediaDevices | undefined = globalThis.navigator.mediaDevices;
  if (!globalThis.isSecureContext || !devices) {
    return 'insecure';
  }
  try {
    const stream = await devices.getUserMedia({ audio: VOICE });
    const [track] = stream.getAudioTracks();
    return track ? new BrowserVoice(stream, track) : 'missing';
  } catch (error) {
    return refusal(error);
  }
}
