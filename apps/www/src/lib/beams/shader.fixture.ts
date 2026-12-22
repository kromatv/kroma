export interface Uniforms {
  [name: string]: readonly number[];
}

export interface FakeGl {
  uniforms: Uniforms;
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
  const keep = (name: string, ...values: number[]) => {
    uniforms[name] = values;
  };
  const context = {
    ...Object.fromEntries(SILENT.map((name) => [name, () => undefined])),
    ...ANSWERS,
    uniform1f: keep,
    uniform2f: keep,
    uniform4f: keep,
    uniform3fv: (name: string, values: number[]) => keep(name, ...values),
    ...answers,
  };
  return { uniforms, context };
}
