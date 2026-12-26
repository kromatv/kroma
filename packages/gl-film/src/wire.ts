import type { ChipBody } from './chip';
import type { FilmBody, FilmStep } from './film';

type Gl = WebGLRenderingContext;

interface Aim {
  place: number;
  size: number;
  offset: number;
}

/** A step that found its places in its program, so that a frame asks the chip for none. */
export interface Wired {
  step: FilmStep;
  program: WebGLProgram;
  body: ChipBody;
  stride: number;
  aims: readonly Aim[];
  view: WebGLUniformLocation | null;
  /** Hand over the numbers of the moment. */
  tell: readonly (() => void)[];
}

function aimsOf(gl: Gl, program: WebGLProgram, { layout }: FilmBody): Aim[] {
  let offset = 0;
  return layout.flatMap(([name, size]) => {
    const aim = { place: gl.getAttribLocation(program, name), size, offset };
    offset += size * 4;
    return aim.place < 0 ? [] : [aim];
  });
}

function tellerOf(gl: Gl, at: WebGLUniformLocation, own: Float32Array): readonly (() => void)[] {
  return [
    () => gl.uniform1fv(at, own),
    () => gl.uniform2fv(at, own),
    () => gl.uniform3fv(at, own),
    () => gl.uniform4fv(at, own),
  ];
}

export interface Ends {
  program: WebGLProgram;
  source: FilmBody;
  body: ChipBody;
}

/** Ties a step to its program and its body. `now` holds the numbers of the moment being drawn. */
export function wire(gl: Gl, step: FilmStep, now: Float32Array) {
  return ({ program, source, body }: Ends): Wired => {
    gl.useProgram(program);
    step.reads.forEach(([name], unit) => gl.uniform1i(gl.getUniformLocation(program, name), unit));
    const tell = step.numbers.flatMap(({ name, size, count, from }) => {
      const at = gl.getUniformLocation(program, name);
      const teller = at && tellerOf(gl, at, now.subarray(from, from + size * count))[size - 1];
      return teller ? [teller] : [];
    });
    return {
      step,
      program,
      body,
      tell,
      stride: source.layout.reduce((sum, [, size]) => sum + size * 4, 0),
      aims: aimsOf(gl, program, source),
      view: gl.getUniformLocation(program, 'uView'),
    };
  };
}
