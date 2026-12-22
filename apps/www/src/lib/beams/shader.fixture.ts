export interface Uniforms {
  [name: string]: readonly number[];
}

export interface FakeGl {
  uniforms: Uniforms;
  calls: unknown[][];
  context: Record<string, unknown>;
}

const SILENT = [
  'shaderSource',
  'compileShader',
  'attachShader',
  'bindAttribLocation',
  'linkProgram',
  'useProgram',
  'bindBuffer',
  'bufferData',
  'enableVertexAttribArray',
  'vertexAttribPointer',
  'viewport',
  'drawArrays',
];

const ANSWERS = {
  FLOAT: 'float',
  ARRAY_BUFFER: 'corners',
  STATIC_DRAW: 'once',
  TRIANGLES: 'triangles',
  VERTEX_SHADER: 'vertex',
  FRAGMENT_SHADER: 'fragment',
  createShader: () => ({}),
  createProgram: () => ({}),
  createBuffer: () => ({}),
  getShaderParameter: () => true,
  getProgramParameter: () => true,
  getUniformLocation: (_program: unknown, name: string) => name,
};

/** A WebGL 2 context that draws nothing and remembers what it was told. */
export function fakeGl(answers: Record<string, unknown> = {}): FakeGl {
  const uniforms: Uniforms = {};
  const calls: unknown[][] = [];
  const keep = (name: string, ...values: number[]) => {
    uniforms[name] = values;
  };
  const heard =
    (name: string) =>
    (...told: unknown[]) => {
      calls.push([name, ...told]);
    };
  const context = {
    ...Object.fromEntries(SILENT.map((name) => [name, heard(name)])),
    ...ANSWERS,
    uniform1f: keep,
    uniform2f: keep,
    uniform4f: keep,
    uniform3fv: (name: string, values: number[]) => keep(name, ...values),
    ...answers,
  };
  return { uniforms, calls, context };
}
