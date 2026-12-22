import { vi } from 'vitest';

export interface Uniforms {
  [name: string]: readonly number[];
}

export interface FakeGl {
  uniforms: Uniforms;
  context: Record<string, unknown>;
}

/** A WebGL 2 context that draws nothing and remembers what it was told. */
export function fakeGl(answers: Record<string, unknown> = {}): FakeGl {
  const uniforms: Uniforms = {};
  const keep = (name: string, ...values: number[]) => {
    uniforms[name] = values;
  };
  const context = {
    createShader: () => ({}),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    getShaderParameter: () => true,
    createProgram: () => ({}),
    attachShader: vi.fn(),
    bindAttribLocation: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: () => true,
    useProgram: vi.fn(),
    bindBuffer: vi.fn(),
    createBuffer: () => ({}),
    bufferData: vi.fn(),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    getUniformLocation: vi.fn((_program: unknown, name: string) => name),
    viewport: vi.fn(),
    drawArrays: vi.fn(),
    uniform1f: keep,
    uniform2f: keep,
    uniform4f: keep,
    uniform3fv: (name: string, values: number[]) => keep(name, ...values),
    ...answers,
  };
  return { uniforms, context };
}
