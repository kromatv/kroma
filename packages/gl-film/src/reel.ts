import { type ChipPicture, checkProgram, keepBody, keepPicture, startProgram } from './chip';
import type { FilmBlend, FilmStep, GlFilm } from './film';
import { readMoment } from './moment';
import { type Wired, wire } from './wire';

type Gl = WebGLRenderingContext;

/** Below this a step adds nothing that eight bits can show. */
const NOTHING = 0.002;

/** A film on the chip. */
export interface Reel {
  /** Draws a second of the film over the whole of the canvas. */
  draw: (seconds: number) => void;
  /** Milliseconds that the hardest second takes at the canvas's size of now: the better of two. */
  tryOut: () => number;
}

function blender(gl: Gl): (blend: FilmBlend) => void {
  const onto = {
    none: gl.ZERO,
    over: gl.ONE_MINUS_SRC_ALPHA,
    add: gl.ONE,
    screen: gl.ONE_MINUS_SRC_COLOR,
    cut: gl.SRC_ALPHA,
  };
  return (blend) => gl.blendFunc(blend === 'cut' ? gl.ZERO : gl.ONE, onto[blend]);
}

function drawBody(gl: Gl, { body, stride, aims }: Wired): void {
  gl.bindBuffer(gl.ARRAY_BUFFER, body.points);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, body.index);
  for (const { place, size, offset } of aims) {
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, size, gl.FLOAT, false, stride, offset);
  }
  gl.drawElements(gl.TRIANGLES, body.count, gl.UNSIGNED_SHORT, 0);
  for (const { place } of aims) {
    gl.disableVertexAttribArray(place);
  }
}

function wireAll(gl: Gl, film: GlFilm, now: Float32Array): (step: FilmStep) => Wired[] {
  const programs = film.programs.map((source) => startProgram(gl, source));
  const bodies = film.bodies.map((source) => ({ source, body: keepBody(gl, source) }));
  for (const program of programs) {
    checkProgram(gl, program);
  }
  return (step) => {
    const [program, body] = [programs[step.program], bodies[step.body]];
    return program && body ? [wire(gl, step, now)({ program, ...body })] : [];
  };
}

function stepper(gl: Gl, pictures: readonly ChipPicture[], now: Float32Array) {
  const blend = blender(gl);
  const enter = ({ into, isFirst }: FilmStep) => {
    const { drawingBufferWidth, drawingBufferHeight } = gl;
    const to = pictures[into];
    const { wide, tall } = to ?? { wide: drawingBufferWidth, tall: drawingBufferHeight };
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.frame ?? null);
    gl.viewport(0, 0, wide, tall);
    if (isFirst) {
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    return [wide, tall] as const;
  };
  return (wired: Wired) => {
    const { step, program, view, tell } = wired;
    const [wide, tall] = enter(step);
    if ((now[step.power] ?? 0) <= NOTHING) {
      return;
    }
    gl.useProgram(program);
    step.reads.forEach(([, picture], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, pictures[picture]?.texture ?? null);
    });
    tell.forEach((hand) => hand());
    gl.uniform2f(view, wide, tall);
    blend(step.blend);
    drawBody(gl, wired);
  };
}

/** Puts a film on the chip. Throws when the chip refuses it. */
export function openReel(gl: Gl, film: GlFilm): Reel {
  const now = new Float32Array(film.stride);
  const wired = wireAll(gl, film, now);
  const steps = film.steps.flatMap(wired);
  const pictures = film.pictures.map((picture) => keepPicture(gl, picture));
  const play = stepper(gl, pictures, now);
  const draw = (seconds: number) => {
    readMoment(film, seconds, now);
    steps.forEach(play);
  };
  gl.clearColor(0, 0, 0, 1);
  gl.enable(gl.BLEND);
  readMoment(film, film.hardest, now);
  for (const step of steps) {
    now[step.step.power] = 1;
    play(step);
  }
  const dot = new Uint8Array(4);
  const timeHardest = () => {
    const begun = performance.now();
    draw(film.hardest);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    return performance.now() - begun;
  };
  return { draw, tryOut: () => Math.min(timeHardest(), timeHardest()) };
}
