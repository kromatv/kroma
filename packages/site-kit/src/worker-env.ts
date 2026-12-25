/// <reference path="./env.d.ts" />

type Ambient = { env?: Record<string, string>; waitUntil?: (p: Promise<unknown>) => void };

const drop = (p: Promise<unknown>) => void p.catch(() => {});

/**
 * The worker's env and `waitUntil`, for code reached through the SSR handler
 * rather than through `machineResponse` (which is handed both). `cloudflare:workers`
 * only exists inside workerd; off it the process environment stands in.
 */
export async function workerContext(): Promise<{
  env: NodeJS.ProcessEnv;
  waitUntil: (p: Promise<unknown>) => void;
}> {
  try {
    const mod = (await import(/* @vite-ignore */ 'cloudflare:workers')) as Ambient;
    const waitUntil = mod.waitUntil;
    return {
      env: mod.env ?? {},
      waitUntil: typeof waitUntil === 'function' ? waitUntil : drop,
    };
  } catch {
    return { env: process.env, waitUntil: drop };
  }
}
