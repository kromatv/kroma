import type { AmbientFrame } from '@kromatv/core';
import { type FrameSampler, hasFrame, SAMPLE_HEIGHT, SAMPLE_WIDTH } from './frame-sampler';

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software/i;

const VERTEX = `
attribute vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`;

const FRAGMENT = `
precision mediump float;
uniform sampler2D frame;
uniform vec2 size;
void main() {
  vec2 cell = (gl_FragCoord.xy - 0.5) / size;
  vec2 tap = 1.0 / (size * 4.0);
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    for (int j = 0; j < 4; j++) {
      sum += texture2D(frame, cell + (vec2(float(i), float(j)) + 0.5) * tap);
    }
  }
  gl_FragColor = sum / 16.0;
}
`;

type GL = WebGLRenderingContext;

function must<T>(value: T | null, what: string): T {
  if (value === null) {
    throw new Error(`ambient glow: no ${what}`);
  }
  return value;
}

const check = (ok: unknown, what: string) => must(ok ? true : null, what);

function compile(gl: GL, type: number, source: string): WebGLShader {
  const shader = must(gl.createShader(type), 'shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  check(gl.getShaderParameter(shader, gl.COMPILE_STATUS), 'compiled shader');
  return shader;
}

function link(gl: GL): WebGLProgram {
  const program = must(gl.createProgram(), 'program');
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.bindAttribLocation(program, 0, 'a');
  gl.linkProgram(program);
  check(gl.getProgramParameter(program, gl.LINK_STATUS), 'linked program');
  return program;
}

function prepare(gl: GL, program: WebGLProgram): void {
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform2f(gl.getUniformLocation(program, 'size'), SAMPLE_WIDTH, SAMPLE_HEIGHT);
  gl.viewport(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
}

const lose = (gl: GL) => gl.getExtension('WEBGL_lose_context')?.loseContext();

function renderer(gl: GL): string {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
}

function openContext(): GL | null {
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_WIDTH;
  canvas.height = SAMPLE_HEIGHT;
  return canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    failIfMajorPerformanceCaveat: true,
    powerPreference: 'low-power',
  });
}

function hardware(gl: GL): GL | null {
  if (SOFTWARE.test(renderer(gl))) {
    lose(gl);
    return null;
  }
  return gl;
}

function readFrame(gl: GL, video: HTMLVideoElement, data: Uint8Array): AmbientFrame | null {
  if (!hasFrame(video)) {
    return null;
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.readPixels(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, data);
  return { width: SAMPLE_WIDTH, height: SAMPLE_HEIGHT, data };
}

/**
 * A sampler that never brings a full frame to the CPU: the GPU copies the decoded
 * frame into a texture and averages it down to 64x72, and only those 18 KB are read
 * back. A 2D canvas would do the same until a browser that sees it read back often
 * moves it to the CPU, where every frame is then copied whole. Null without a
 * GPU: a software WebGL converts every pixel of the frame on the CPU to upload it.
 */
export function openGlSampler(): FrameSampler | null {
  const context = openContext();
  const gl = context && hardware(context);
  if (!gl) {
    return null;
  }
  prepare(gl, link(gl));
  const data = new Uint8Array(SAMPLE_WIDTH * SAMPLE_HEIGHT * 4);
  return {
    read: (video) => readFrame(gl, video, data),
    dispose: () => lose(gl),
  };
}
