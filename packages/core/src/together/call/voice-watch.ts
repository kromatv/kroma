import type { Schedule } from '../timing';
import type { CallVoice } from './call-media';
import { SpeakingGate } from './speaking-gate';

const SAMPLE_MS = 100;

/** How a {@link VoiceWatch} samples, and whom it tells. */
export interface VoiceWatchOptions {
  schedule: Schedule;
  onChange: (heard: { speaking: boolean }) => void;
}

/** Whether the person's own voice is heard, sampled ten times a second
 * while the microphone is on. Stopping it says nothing. */
export class VoiceWatch {
  private readonly options: VoiceWatchOptions;
  private gate = new SpeakingGate();
  private cancel: (() => void) | null = null;

  constructor(options: VoiceWatchOptions) {
    this.options = options;
  }

  start(voice: CallVoice): void {
    this.stop();
    this.gate = new SpeakingGate();
    this.next(voice);
  }

  stop(): void {
    this.cancel?.();
    this.cancel = null;
  }

  private next(voice: CallVoice): void {
    this.cancel = this.options.schedule(() => this.sample(voice), SAMPLE_MS);
  }

  private sample(voice: CallVoice): void {
    const speaking = this.gate.sample(voice.level());
    if (speaking !== null) {
      this.options.onChange({ speaking });
    }
    this.next(voice);
  }
}
