const LOUD = 0.06;
const QUIET = 0.03;
const LOUD_SAMPLES = 2;
const QUIET_SAMPLES = 6;

/** Whether a voice is heard, from its level sampled at a steady pace, from 0
 * to 1: on after two samples above a whisper, off after six below a lower
 * one, so a breath neither starts nor ends it. */
export class SpeakingGate {
  private on = false;
  private run = 0;

  /** The new answer when `level` changed it, otherwise null. */
  sample(level: number): boolean | null {
    const crossing = this.on ? level < QUIET : level > LOUD;
    this.run = crossing ? this.run + 1 : 0;
    if (this.run < (this.on ? QUIET_SAMPLES : LOUD_SAMPLES)) {
      return null;
    }
    this.on = !this.on;
    this.run = 0;
    return this.on;
  }
}
