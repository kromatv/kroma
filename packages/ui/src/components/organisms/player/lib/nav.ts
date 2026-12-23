import type { Direction } from '@kromatv/spatial-nav';
import type { PlayerFlags } from '#ui/components/organisms/player/types';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';

/**
 * The unified input model. ONE navigation contract drives both the D-pad (TV
 * remote) and the mouse (hover = focus, click = OK), so every control responds
 * to both without per-platform branches (§15). Logical keys come from
 * `resolveRemoteKey`, shared with the rest of the TV shell.
 */
export type { RemoteKey } from '#ui/lib/keys/remote-keys';

/** Where in the chrome the navigator's focus is: the top bar's Back button, the
 * seek bar, the skip-intro pill, or one of the row's controls. The bottom
 * "À suivre" sheet is the {@link Overlay} `sheet`, opened by ▼ from the row. */
export type Spot = 'back' | 'progress' | 'skip' | ControlId;

/** An open panel that captures navigation until dismissed. */
export type Overlay = 'settings' | 'audio' | 'subtitles' | 'chapters' | 'sheet' | null;

/**
 * Every focusable control in the middle row, in visual order. The cluster stops
 * (`volume`, `pip`, `fullscreen`) are gated by feature flags a disabled flag
 * removes the control AND its focus stop (§4c), computed by {@link controlOrder}.
 */
export type ControlId =
  | 'rewind'
  | 'play'
  | 'forward'
  | 'next'
  | 'volume'
  | 'subtitles'
  | 'audio'
  | 'settings'
  | 'cast'
  | 'pip'
  | 'fullscreen';

/** Build the present control row from the flags + whether there's a next episode.
 * Absent controls leave no gap and no trapped D-pad stop. */
export function controlOrder(flags: PlayerFlags, hasNext: boolean): ControlId[] {
  const row: ControlId[] = ['rewind', 'play', 'forward'];
  if (hasNext) {
    row.push('next');
  }
  if (flags.volume) {
    row.push('volume');
  }
  if (flags.tracks !== false) {
    row.push('subtitles', 'audio');
  }
  row.push('settings');
  // Right after settings, left of the window controls: casting is about the
  // film, pip and fullscreen are about this window.
  if (flags.cast) {
    row.push('cast');
  }
  if (flags.pip) {
    row.push('pip');
  }
  if (flags.fullscreen) {
    row.push('fullscreen');
  }
  return row;
}

const EVERY_CONTROL = controlOrder(
  {
    volume: true,
    pip: true,
    fullscreen: true,
    cast: true,
    pointer: true,
    arrowSeek: true,
  },
  true,
);

/** A control's slot in the row whichever others are present, so one that
 * arrives late (the next episode, cast) takes its place rather than the end. */
export const controlSlot = (id: ControlId): number => EVERY_CONTROL.indexOf(id);

interface ChromePress {
  direction: Direction;
  spot: Spot | null;
  controls: readonly Spot[];
}

/** What a press past the edge of the shown chrome asks for: Up from the back button
 *  puts it away, Down from the row raises the up-next sheet. Null leaves the press to
 *  the navigator. */
export function chromeEdge({ direction, spot, controls }: ChromePress): 'hide' | 'sheet' | null {
  if (spot === 'back') {
    return direction === 'up' ? 'hide' : null;
  }
  const onRow = spot !== null && controls.includes(spot);
  return onRow && direction === 'down' ? 'sheet' : null;
}

/**
 * Imperative handle an open panel exposes so the player shell can give it Back
 * first: `onKey` returns true when the panel took the press (a sub-view stepping
 * up to its menu), false to let the shell close the panel.
 */
export interface PanelHandle {
  onKey(key: RemoteKey): boolean;
}
