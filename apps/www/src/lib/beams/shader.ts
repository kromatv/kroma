type Gl = WebGL2RenderingContext;

const VERTEX = `#version 300 es
in vec2 corner;
void main() {
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

const OPTIONS: WebGLContextAttributes = {
  alpha: false,
  antialias: false,
  depth: false,
  stencil: false,
  powerPreference: 'low-power',
};

function compiled(gl: Gl, kind: number, source: string): WebGLShader | null {
  const shader = gl.createShader(kind);
  if (!shader) {
    return null;
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
}

function linked(gl: Gl, fragment: string): WebGLProgram | null {
  const program = gl.createProgram();
  const corner = compiled(gl, gl.VERTEX_SHADER, VERTEX);
  const picture = compiled(gl, gl.FRAGMENT_SHADER, fragment);
  if (!program || !corner || !picture) {
    return null;
  }
  gl.attachShader(program, corner);
  gl.attachShader(program, picture);
  gl.bindAttribLocation(program, 0, 'corner');
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

function coverScreen(gl: Gl) {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
}

export interface Shader {
  gl: Gl;
  uniform: (name: string) => WebGLUniformLocation | null;
  draw: () => void;
}

/** Runs a fragment shader over a whole canvas. Null where WebGL 2 is missing. */
export function openShader(canvas: HTMLCanvasElement, fragment: string): Shader | null {
  const gl = canvas.getContext('webgl2', OPTIONS);
  const program = gl && linked(gl, fragment);
  if (!gl || !program) {
    return null;
  }
  gl.useProgram(program);
  coverScreen(gl);
  const places = new Map<string, WebGLUniformLocation | null>();
  const uniform = (name: string) => {
    const known = places.get(name) ?? gl.getUniformLocation(program, name);
    places.set(name, known);
    return known;
  };
  return { gl, uniform, draw: () => gl.drawArrays(gl.TRIANGLES, 0, 3) };
}
