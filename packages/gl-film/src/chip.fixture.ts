export type Call = readonly [name: string, ...told: unknown[]];

/** What a fake chip answers where the real one would say how it went. */
interface Answers {
  linked?: boolean;
  /** The calls that find the context lost, and get nothing. */
  lost?: readonly string[];
  /** The names that a program has no use for. */
  unused?: readonly string[];
}

/** A graphics chip that draws nothing, and writes down what it was told. */
export function fakeChip({ linked = true, lost = [], unused = [] }: Answers = {}) {
  const calls: Call[] = [];
  let made = 0;
  const own: Readonly<Record<string, (...told: unknown[]) => unknown>> = {
    getProgramParameter: () => linked,
    getProgramInfoLog: () => 'no such uniform',
    getAttachedShaders: () => ['a shader'],
    getShaderInfoLog: () => 'line 3',
    getAttribLocation: (_, name) => (unused.includes(String(name)) ? -1 : 0),
    getUniformLocation: (_, name) => (unused.includes(String(name)) ? null : name),
    getExtension: () => ({ loseContext: () => calls.push(['loseContext']) }),
    ...Object.fromEntries(lost.map((name) => [name, () => null])),
  };
  const size = { drawingBufferWidth: 640, drawingBufferHeight: 360 };
  const gl = new Proxy<WebGLRenderingContext>(Object.create(size), {
    get(target, name) {
      const called = String(name);
      if (called in target || called === called.toUpperCase()) {
        return Reflect.get(target, name) ?? called;
      }
      return (...told: unknown[]) => {
        calls.push([called, ...told]);
        made += 1;
        return own[called] ? own[called](...told) : `${called} ${made}`;
      };
    },
  });
  const told = (...names: string[]) => calls.filter(([name]) => names.includes(name));
  return { gl, calls, told };
}
