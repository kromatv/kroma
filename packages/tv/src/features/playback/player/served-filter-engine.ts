import { servedAudioFilter } from '@kromatv/core';
import type { AudioFilterMode } from '@kromatv/ui';
import { BaseTvEngine, type EngineOptions } from '#tv/features/playback/player/base-engine';
import type { MasterOpening } from '#tv/features/playback/player/master-url';

/** An engine whose player has no sound filter of its own: the server plays the
 * mode, so a file opens as a master for as long as one is on. */
export abstract class ServedFilterEngine extends BaseTvEngine {
  protected constructor(opts: EngineOptions) {
    super(opts);
    if (this.filter !== 'off' && this.mode === 'direct') {
      this.filterMaster = true;
      this.mode = 'master';
      this.placeAt(opts.startSec);
    }
  }

  protected override opening(): MasterOpening {
    return { ...super.opening(), sound: servedAudioFilter(this.filter) };
  }

  /** Reloads the source at the current position with the new filter mode; a
   * filtered direct source moves onto the remux, and vice versa when turned off. */
  setAudioFilter(mode: AudioFilterMode): void {
    if (mode === this.filter) {
      return;
    }
    this.filter = mode;
    if (this.mode === 'direct') {
      this.filterMaster = true;
      this.mode = 'master';
    } else if (mode === 'off' && this.filterMaster && !this.fellBack) {
      this.filterMaster = false;
      this.mode = 'direct';
    }
    this.listeners.onWaiting();
    this.reanchor(this.position());
  }
}
