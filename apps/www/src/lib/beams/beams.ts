import FRAGMENT from '#site/lib/beams/beams.frag.glsl?raw';
import { lightOf, wheelLedBy } from '#site/lib/beams/light';
import { openShader, type Shader } from '#site/lib/beams/shader';
import { ARRIVED, type Voyage, voyageAt } from '#site/lib/beams/voyage';
import { drawsMotion } from '#site/lib/device';
import { everyFrame } from '#site/lib/every-frame';
import { Pace } from '#site/lib/pace';

const SHARPEST = 1.25;
const LONGEST_FRAME = 0.1;
const ALMOST_THERE = { rootMargin: '10% 0px' };

export interface Stage {
  canvas: HTMLCanvasElement;
  lamp: Element;
  words: Element;
  /** The colour of the ring that leads, counted from the top. Left out, all six are equal. */
  color?: number;
}

export interface Beams {
  play: () => void;
  pause: () => void;
  stop: () => void;
}

function measured({ canvas, lamp, words }: Stage) {
  const room = canvas.getBoundingClientRect();
  const light = lamp.getBoundingClientRect();
  const text = words.getBoundingClientRect();
  return {
    size: [room.width, room.height] as const,
    lamp: [light.x - room.x + light.width / 2, light.y - room.y + light.height / 2] as const,
    words: [
      text.x - room.x + text.width / 2,
      text.y - room.y + text.height / 2,
      text.width / 2,
      text.height / 2,
    ] as const,
    unit: Math.min(900, Math.max(300, room.width * 0.43)),
  };
}

function place({ gl, uniform }: Shader, stage: Stage, scale: number) {
  const at = measured(stage);
  const { canvas } = stage;
  canvas.width = Math.max(1, Math.round(at.size[0] * scale));
  canvas.height = Math.max(1, Math.round(at.size[1] * scale));
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.uniform2f(uniform('uResolution'), canvas.width, canvas.height);
  gl.uniform2f(uniform('uSize'), ...at.size);
  gl.uniform2f(uniform('uLamp'), ...at.lamp);
  gl.uniform4f(uniform('uWords'), ...at.words);
  gl.uniform1f(uniform('uUnit'), at.unit);
}

function draw({ gl, uniform, draw: paint }: Shader, voyage: Voyage) {
  gl.uniform1f(uniform('uTravel'), voyage.travel);
  gl.uniform1f(uniform('uDrift'), voyage.travel);
  gl.uniform1f(uniform('uReach'), voyage.reach);
  gl.uniform1f(uniform('uStretch'), voyage.stretch);
  paint();
}

interface Loop {
  start: () => void;
  halt: () => void;
}

const nothing = () => {};

function loopOf(onFrame: (elapsed: number) => void): Loop {
  let halt = nothing;
  const start = () => {
    halt();
    halt = everyFrame(onFrame);
  };
  return { start, halt: () => halt() };
}

function animated(shader: Shader, stage: Stage) {
  const isStill = !drawsMotion();
  let voyage = isStill ? ARRIVED : voyageAt(0);
  let seconds = isStill ? ARRIVED.travel : 0;
  let scale = Math.min(SHARPEST, devicePixelRatio);
  const pace = new Pace(scale);
  const redraw = () => {
    place(shader, stage, scale);
    draw(shader, voyage);
  };
  const loop = loopOf((elapsed) => {
    pace.tick(elapsed);
    if (pace.scale !== scale) {
      scale = pace.scale;
      place(shader, stage, scale);
    }
    seconds += Math.min(LONGEST_FRAME, elapsed / 1000);
    voyage = voyageAt(seconds);
    draw(shader, voyage);
  });
  return { loop, redraw };
}

function whileWatched({ start, halt }: Loop) {
  const state = { isWanted: false, isSeen: false };
  return (change: Partial<typeof state>) => {
    Object.assign(state, change);
    if (state.isWanted && state.isSeen) {
      start();
    } else {
      halt();
    }
  };
}

/** Gives back the pixels of a canvas that nobody sees. */
function empty(canvas: HTMLCanvasElement) {
  canvas.width = 1;
  canvas.height = 1;
}

/** Shines the beams of the KROMA intro out from behind an element, dimmer where
 *  they pass behind the words. They move from `play` to `pause`, while in sight. */
export function shineBeams(stage: Stage): Beams | null {
  const shader = openShader(stage.canvas, FRAGMENT);
  if (!shader) {
    return null;
  }
  shader.gl.uniform3fv(shader.uniform('uWheel'), wheelLedBy(stage.color).flatMap(lightOf));
  const { loop, redraw } = animated(shader, stage);
  const change = whileWatched(loop);
  let isAway = false;
  const refresh = () => (isAway ? empty(stage.canvas) : redraw());
  const sight = new IntersectionObserver((entries) => {
    isAway = entries.at(-1)?.isIntersecting !== true;
    refresh();
    change({ isSeen: !isAway });
  }, ALMOST_THERE);
  const shape = new ResizeObserver(refresh);
  sight.observe(stage.canvas);
  shape.observe(stage.canvas);
  return {
    play: () => change({ isWanted: true }),
    pause: () => change({ isWanted: false }),
    stop: () => {
      loop.halt();
      sight.disconnect();
      shape.disconnect();
    },
  };
}
