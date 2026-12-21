import { repeat, type Schedule } from '../timing';
import type { CallVoice } from './call-media';
import { SpeakingGate } from './speaking-gate';

const SAMPLE_MS = 100;

/** How {@link watchVoice} samples, and whom it tells. */
export interface VoiceWatchOptions {
  schedule: Schedule;
  onChange: (heard: { speaking: boolean }) => void;
}

/** Samples the person's own voice ten times a second and tells `onChange`
 * when it starts or stops being heard, until the returned function is
 * called, which says nothing. */
export function watchVoice(
  voice: CallVoice,
  { schedule, onChange }: VoiceWatchOptions,
): () => void {
  const gate = new SpeakingGate();
  return repeat(schedule, SAMPLE_MS, () => {
    const speaking = gate.sample(voice.level());
    if (speaking !== null) {
      onChange({ speaking });
    }
  });
}
