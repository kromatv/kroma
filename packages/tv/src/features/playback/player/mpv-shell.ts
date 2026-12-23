import { z } from 'zod';
import type { TauriBridge } from '#tv/shared/playback/engine';

type MpvArg = string | number | boolean;

const FULL_VOLUME = 100;

const PropertyChange = z.object({ name: z.string(), data: z.unknown().optional() });
const FileEnd = z.object({ reason: z.unknown().optional() });

/** What an engine hears from the mpv process. */
export interface MpvEvents {
  property: (name: string, data: unknown) => void;
  loaded: () => void;
  ended: () => void;
  broken: () => void;
  /** The process itself crashed, exited or never became reachable. */
  gone: () => void;
}

/** The desktop shell's one mpv process, which outlives the engine that drives it. */
export class MpvShell {
  private readonly bridge: TauriBridge;
  private readonly unlisten: Array<() => void> = [];
  private closed = false;

  constructor(bridge: TauriBridge) {
    this.bridge = bridge;
  }

  command(...args: MpvArg[]): void {
    void this.bridge.core.invoke('mpv_command', { args }).catch(() => undefined);
  }

  set(name: string, value: MpvArg): void {
    this.command('set_property', name, value);
  }

  setGain(gain: number): void {
    this.set('volume', gain * FULL_VOLUME);
  }

  /** Opens `url` at `startSec`, which mpv seeks to while it opens rather than
   * buffering at 0 first. */
  load(url: string, startSec: number, refused: () => void): void {
    void this.bridge.core.invoke('mpv_load', { url, start: startSec }).catch(refused);
  }

  /** Listens to the process, then asks once whether it is alive: one that died
   * before anybody listened sends no event at all. */
  async listen(on: MpvEvents): Promise<void> {
    await Promise.all([
      this.hear('mpv://property', (payload) => {
        const change = PropertyChange.safeParse(payload);
        if (change.success) {
          on.property(change.data.name, change.data.data);
        }
      }),
      this.hear('mpv://file-loaded', on.loaded),
      this.hear('mpv://end-file', (payload) => {
        const reason = FileEnd.safeParse(payload).data?.reason;
        if (reason === 'eof') {
          on.ended();
        }
        if (reason === 'error') {
          on.broken();
        }
      }),
      this.hear('mpv://error', on.gone),
      this.hear('mpv://exited', on.gone),
    ]);
    const status = await this.bridge.core.invoke('mpv_status').catch(() => null);
    if (status === 'dead' && !this.closed) {
      on.gone();
    }
  }

  private async hear(event: string, on: (payload: unknown) => void): Promise<void> {
    const stop = await this.bridge.event.listen(event, ({ payload }) => {
      if (!this.closed) {
        on(payload);
      }
    });
    if (this.closed) {
      stop();
    } else {
      this.unlisten.push(stop);
    }
  }

  /** Stops listening and stops the file, and leaves the process idle at its normal
   * speed and volume for the next item. */
  close(): void {
    this.closed = true;
    for (const stop of this.unlisten) {
      stop();
    }
    this.unlisten.length = 0;
    this.set('speed', 1);
    this.setGain(1);
    this.command('stop');
  }
}
