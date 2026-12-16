// Adapts the web app's providers (auth, i18n, router, session) into the neutral
// KromaHost the module SDK defines, then resolves + starts the registry.

import { createHostBase, type KromaHost } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { createModuleRuntime, type ModuleRuntime } from '#web/modules/registry';
import { useAuth } from '#web/shared/lib/providers/auth';

/** Resolves + starts the module registry against a host adapted from the app's
 *  providers, returning the wired host once ready. The host is built ONCE and
 *  reads the latest auth / i18n / router values through a ref: re-creating it
 *  each render would re-run the effect, call setHost, and loop (React error
 *  #185). */
export function useModuleHost(revision = 0, provided?: ModuleRuntime): KromaHost | null {
  const auth = useAuth();
  const [owned] = useState(() =>
    provided ? null : createModuleRuntime(() => auth.client.modules.list()),
  );
  const runtime = provided ?? owned;
  if (!runtime) {
    throw new Error('Module host requires its runtime');
  }
  const { registry: moduleRegistry, bus: appBus, remotes, listModules } = runtime;
  useEffect(() => runtime.retain(), [runtime]);
  const navigate = useNavigate();
  const t = useT('');
  const locale = useLocale();

  // Updated outside render (the React Compiler turns in-render mutation into an
  // update loop); the host is built once and reads the latest values through it.
  const latest = useRef({ navigate, t, locale, auth });
  useEffect(() => {
    latest.current = { navigate, t, locale, auth };
  });

  const [host, setHost] = useState<KromaHost | null>(null);
  const authed = auth.user != null;
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- intentional re-run key; revision re-wires modules after install/uninstall/enable
  useEffect(() => {
    if (!authed) {
      return undefined;
    }
    let alive = true;
    const base = createHostBase(
      () => ({
        client: latest.current.auth.client,
        user: latest.current.auth.user,
        t: latest.current.t,
        locale: latest.current.locale,
        // The module system uses plain string paths; the concrete router types its
        // routes, so the cast lives at this single boundary.
        navigate: (to) => void latest.current.navigate({ to } as never),
      }),
      appBus,
    );
    void (async () => {
      try {
        const switchedOff = listModules().then(
          (listed) => new Set(listed.filter((m) => m.enabled === false).map((m) => m.id)),
          () => undefined,
        );
        await remotes.loadRuntimeRemotes(moduleRegistry);
        if (!alive) {
          return;
        }
        const skip = await switchedOff;
        if (!alive) {
          return;
        }
        const wired = await moduleRegistry.start(base, skip);
        if (alive) {
          setHost(wired);
        }
      } catch (e) {
        console.error('[modules] host start failed', e);
        if (alive) {
          setHost({ ...base, getModuleApi: () => undefined });
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [authed, revision, moduleRegistry, appBus, remotes, listModules]);
  return host;
}
