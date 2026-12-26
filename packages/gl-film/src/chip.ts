import type { FilmBody, FilmPicture, FilmProgram } from './film';

type Gl = WebGLRenderingContext;

export interface ChipBody {
  points: WebGLBuffer;
  index: WebGLBuffer;
  count: number;
}

export interface ChipPicture {
  texture: WebGLTexture;
  frame: WebGLFramebuffer;
  wide: number;
  tall: number;
}

function shaderOf(gl: Gl, kind: number, source: string): WebGLShader {
  const shader = gl.createShader(kind);
  if (!shader) {
    throw new Error('the context is lost');
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

/** Starts to build a program, and returns at once: the chip may do several at the same time. */
export function startProgram(gl: Gl, source: FilmProgram): WebGLProgram {
  const program = gl.createProgram();
  gl.attachShader(program, shaderOf(gl, gl.VERTEX_SHADER, source.vertex));
  gl.attachShader(program, shaderOf(gl, gl.FRAGMENT_SHADER, source.fragment));
  gl.linkProgram(program);
  return program;
}

/** Waits for a program, and throws when the chip refused it. */
export function checkProgram(gl: Gl, program: WebGLProgram): void {
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const shaders = gl.getAttachedShaders(program) ?? [];
    const why = shaders.map((shader) => gl.getShaderInfoLog(shader)).join(' ');
    throw new Error(`program refused: ${gl.getProgramInfoLog(program)} ${why}`);
  }
}

/** Keeps a body on the chip. */
export function keepBody(gl: Gl, { points, index }: FilmBody): ChipBody {
  const body = { points: gl.createBuffer(), index: gl.createBuffer(), count: index.length };
  gl.bindBuffer(gl.ARRAY_BUFFER, body.points);
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, body.index);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  return body;
}

function keepSmaller(gl: Gl): void {
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
}

/** Makes a picture on the chip that can be drawn into and read. */
export function keepPicture(gl: Gl, picture: FilmPicture): ChipPicture {
  const { wide, tall, dots, isEndless, isFarToo } = picture;
  const texture = gl.createTexture();
  const edge = isEndless ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, wide, tall, 0, gl.RGBA, gl.UNSIGNED_BYTE, dots ?? null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, edge);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, edge);
  if (isFarToo) {
    keepSmaller(gl);
  }
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  return { texture, frame, wide, tall };
}
