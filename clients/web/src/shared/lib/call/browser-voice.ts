import type { CallRefusal, CallVoice } from '@kromatv/core';
import { type OpenedDevice, openDevice } from '#web/shared/lib/call/browser-devices';

const LOUDNESS = 3;
const WINDOW = 512;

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

  constructor({ stream, track }: OpenedDevice) {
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

/** Opens the browser's microphone, or says why it did not. `lost` runs if the
 * browser takes it back. */
export function openMicrophone(lost: () => void): Promise<CallVoice | CallRefusal> {
  return openDevice({ audio: VOICE }, { from: (opened) => new BrowserVoice(opened), lost });
}
