/** The player a {@link PlaybackCoordinator} keeps in step, as a shell wraps its
 * engine. `seek` settles once the player can play at the new spot; how long that
 * takes is what later seeks aim ahead by. `setRate` is only called when
 * `canChangeRate()` holds, with a rate between 0.95 and 1.05. */
export interface TogetherPlayer {
  positionMs(): number;
  play(): void;
  pause(): void;
  seek(positionMs: number): Promise<void> | void;
  setRate?(rate: number): void;
  canChangeRate(): boolean;
}
