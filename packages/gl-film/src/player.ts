import type { GlFilm } from './film';
import { secondAt } from './moment';
import { openReel, type Reel } from './reel';

/** Dots that a film draws at most: a 4K screen. */
const MOST = 3840 * 2160;

/** How large it is drawn, of the screen's own size: the first that is fast enough. */
const SIZES = [1, 0.75, 0.5, 0.375, 0.25, 0.1875];

/** The smallest size for any screen, and how many dots a smaller one still has to have. */
const [SMALL, FEW] = [0.375, 200_000];

/** Milliseconds a frame may take, of the 16 there are. */
const FAST = 9;

/** With the smallest picture: fifteen frames in a second still are a film. */
const SLOWEST = 66;

const BARE: WebGLContextAttributes = { antialias: false, depth: false, stencil: false };

export interface Heard {
  isReady: () => void;
  isOver: () => void;
  isLost: () => void;
}

export interface Player {
  /** Plays as if the film began at `begun`, on the clock of `performance.now()`. */
  play: (begun: number) => void;
  /** Lets it go on past its rest, from now on. */
  letEnd: () => void;
  close: () => void;
}

function canvasIn(host: HTMLElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%' });
  host.appendChild(canvas);
  return canvas;
}

/** Makes the canvas as large as the device can keep up with, and says whether it can at all. */
function fits(canvas: HTMLCanvasElement, reel: Reel): boolean {
  const { clientWidth, clientHeight } = canvas;
  const most = Math.sqrt(MOST / Math.max(1, clientWidth * clientHeight));
  const dense = Math.min(window.devicePixelRatio, most);
  const dots = clientWidth * clientHeight * dense ** 2;
  const sizes = SIZES.filter((size) => size >= SMALL || dots * size ** 2 >= FEW);
  let took = 0;
  const isFast = sizes.some((size) => {
    canvas.width = Math.max(1, Math.round(clientWidth * dense * size));
    canvas.height = Math.max(1, Math.round(clientHeight * dense * size));
    took = reel.tryOut();
    return took < FAST;
  });
  return isFast || took < SLOWEST || reel.tryOut() < SLOWEST;
}

function reelOn(canvas: HTMLCanvasElement, film: GlFilm): Reel | null {
  const gl = canvas.getContext('webgl', BARE);
  if (!gl) {
    return null;
  }
  try {
    const reel = openReel(gl, film);
    return fits(canvas, reel) ? reel : null;
  } catch {
    return null;
  }
}

function roller(reel: Reel, { seconds, rest }: GlFilm, isOver: () => void) {
  let frame = 0;
  let freed = Number.POSITIVE_INFINITY;
  const stop = () => cancelAnimationFrame(frame);
  const play = (begun: number) => {
    const next = (now: number) => {
      const at = secondAt(rest, (now - begun) / 1000, (freed - begun) / 1000);
      reel.draw(at);
      if (at < seconds) {
        frame = requestAnimationFrame(next);
      } else {
        isOver();
      }
    };
    stop();
    frame = requestAnimationFrame(next);
  };
  const letEnd = () => {
    freed = Math.min(freed, performance.now());
  };
  return { play, letEnd, stop };
}

/** Plays a film in a canvas of its own, over the whole of `host`. */
export function openPlayer(host: HTMLElement, film: GlFilm, heard: Heard): Player {
  const canvas = canvasIn(host);
  const reel = reelOn(canvas, film);
  const roll = reel && roller(reel, film, heard.isOver);
  const lost = () => {
    roll?.stop();
    heard.isLost();
  };
  canvas.addEventListener('webglcontextlost', lost);
  if (reel) {
    reel.draw(0);
    heard.isReady();
  } else {
    heard.isLost();
  }
  return {
    play: (begun) => roll?.play(begun),
    letEnd: () => roll?.letEnd(),
    close: () => {
      roll?.stop();
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    },
  };
}
