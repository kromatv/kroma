import { webDocument } from '@kromatv/ui/kit';

const HOLD_DELAY_MS = 300;
const HOLD_REPEAT_MS = 100;

const REMOTE_KEY = new Map([
  ['next', 'MediaFastForward'],
  ['prev', 'MediaRewind'],
  ['hold:forward:begin', 'MediaFastForward'],
  ['hold:back:begin', 'MediaRewind'],
]);

type MediaKeyCommand =
  | { does: 'skip'; sec: number }
  | { does: 'press' | 'hold'; key: string }
  | { does: 'release' }
  | { does: 'nothing' };

/** What a media key the shell caught asks of the player: a skip by seconds, or a key
 * of the remote. A play while the film plays asks nothing, nor does a pause while it
 * is paused. */
export function mediaKeyCommand(
  action: string,
  { playing }: { playing: boolean },
): MediaKeyCommand {
  const skip = /^skip:(-?[\d.]+)$/.exec(action);
  if (skip) {
    return { does: 'skip', sec: Number(skip[1]) };
  }
  const held = action.startsWith('hold:');
  if (held && action.endsWith(':end')) {
    return { does: 'release' };
  }
  const key = REMOTE_KEY.get(action);
  if (key !== undefined) {
    return { does: held ? 'hold' : 'press', key };
  }
  const already = playing ? 'play' : 'pause';
  if (action === already) {
    return { does: 'nothing' };
  }
  return { does: 'press', key: 'MediaPlayPause' };
}

function sendKey(init: { key: string; repeat: boolean }): void {
  webDocument()?.dispatchEvent(new KeyboardEvent('keydown', { ...init, bubbles: true }));
}

/** A remote key sent to the page, once or again and again until it is let go. */
export class RemoteKey {
  private delay: ReturnType<typeof setTimeout> | undefined;
  private repeat: ReturnType<typeof setInterval> | undefined;

  press(key: string): void {
    sendKey({ key, repeat: false });
  }

  hold(key: string): void {
    this.release();
    this.press(key);
    this.delay = setTimeout(() => {
      this.repeat = setInterval(() => sendKey({ key, repeat: true }), HOLD_REPEAT_MS);
    }, HOLD_DELAY_MS);
  }

  release(): void {
    clearTimeout(this.delay);
    clearInterval(this.repeat);
  }
}
