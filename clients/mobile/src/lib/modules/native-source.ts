import type { KromaClient } from '@kromatv/client';
import type { NativeSource } from './native-modules';
import { nativeSharedScope } from './shared-scope';

/** The text at `url`, or a throw naming the status it answered. The server
 *  serves a module's frontend files to anyone, so no session goes with it. */
export async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`${url} answered ${res.status}`);
  }
  return res.text();
}

/** Where the app reads native module frontends from on `client`'s server. */
export function nativeSourceOf(client: {
  baseUrl: string;
  modules: Pick<KromaClient['modules'], 'list'>;
}): NativeSource {
  return {
    listModules: () => client.modules.list(),
    fetchSource: fetchText,
    baseUrl: client.baseUrl,
    shared: nativeSharedScope(),
  };
}
