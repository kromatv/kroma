// Adapts the web app's providers (auth, i18n, router, session) into the neutral
// KromaHost the module SDK defines, then resolves + starts the registry.

import {
  createHostBase,
  type HostBase,
  type HostSource,
  type KromaHost,
} from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import { useNavigate } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createModuleRuntime, type ModuleRuntime } from '#web/modules/registry';
import { startModules } from '#web/modules/start-modules';
import { useAuth } from '#web/shared/lib/providers/auth';

const withoutModules = (base: HostBase, error: unknown): KromaHost => {
  console.error('[modules] host start failed', error);
  return { ...base, getModuleApi: () => undefined };
};

function useHostSource(): () => HostSource {
  const auth = useAuth();
  const navigate = useNavigate();
  const t = useT('');
  const locale = useLocale();

  // Updated outside render (the React Compiler turns in-render mutation into an
  // update loop); the host is built once and reads the latest values through it.
  const latest = useRef({ auth, t, locale, navigate });
  useEffect(() => {
    latest.current = { auth, t, locale, navigate };
  });

  return useCallback(
    () => ({
      client: latest.current.auth.client,
      user: latest.current.auth.user,
      t: latest.current.t,
      locale: latest.current.locale,
      // The module system uses plain string paths; the concrete router types its
      // routes, so the cast lives at this single boundary.
      navigate: (to) => void latest.current.navigate({ to } as never),
    }),
    [],
  );
}

/** Resolves + starts the module registry against a host adapted from the app's
 *  providers, returning the wired host once ready. The host is built ONCE and
 *  reads the latest auth / i18n / router values through a ref: re-creating it
 *  each render would re-run the effect, call setHost, and loop (React error
 *  #185). */
export function useModuleHost(revision = 0, provided?: ModuleRuntime): KromaHost | null {
  const { client, user } = useAuth();
  const [runtime] = useState(() => provided ?? createModuleRuntime(() => client.modules.list()));
  const source = useHostSource();
  const [host, setHost] = useState<KromaHost | null>(null);
  const authed = user !== null;
  useEffect(() => runtime.retain(), [runtime]);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- intentional re-run key; revision re-wires modules after install/uninstall/enable
  useEffect(() => {
    if (!authed) {
      return undefined;
    }
    const page = new AbortController();
    const base = createHostBase(source, runtime.bus);
    void startModules(runtime, base, page.signal)
      .catch((error: unknown) => withoutModules(base, error))
      .then((started) => {
        if (started && !page.signal.aborted) {
          setHost(started);
        }
      });
    return () => page.abort();
  }, [authed, revision, runtime, source]);
  return host;
}
