export type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

type Bridge = { core?: { invoke?: Invoke } } | undefined;

/** Calls a command of the shell, or null in a plain browser. */
export function tauriInvoke(): Invoke | null {
  const bridge: Bridge = Reflect.get(globalThis, '__TAURI__');
  return bridge?.core?.invoke ?? null;
}
