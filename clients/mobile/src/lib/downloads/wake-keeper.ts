import { completeHandler } from '@kesha-antonov/react-native-background-downloader';

const HOLD_MS = 20_000;

/** The few seconds iOS wakes the app for when a transfer ends, kept so the
 * queue can hand the next title to the system before the app is suspended
 * again. Handed back on {@link WakeKeeper.release}, or after 20 s at most. */
export class WakeKeeper {
  private held: { taskId: string; timer: ReturnType<typeof setTimeout> } | null = null;

  hold(taskId: string): void {
    if (this.held) {
      return;
    }
    this.held = { taskId, timer: setTimeout(this.release, HOLD_MS) };
  }

  readonly release = (): void => {
    if (!this.held) {
      return;
    }
    clearTimeout(this.held.timer);
    const { taskId } = this.held;
    this.held = null;
    void completeHandler(taskId)?.catch(() => undefined);
  };
}
