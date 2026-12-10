import type { User } from '@kromatv/client/accounts';
import { createQueryClient } from '@kromatv/client/query';
import { AdminHostProvider } from '@kromatv/module-sdk';
import { I18nProvider } from '@kromatv/ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useMemo, useState } from 'react';
import { View, type ViewProps } from 'react-native';
import { AdminPlatformContext, type AdminTarget } from '#admin/admin-platform';
import { targetHref } from '#admin/admin-target';

const BASE = 'http://kroma.test';

/** A signed-in client that reaches no server: every request it makes fails. */
export function offlineClient() {
  return createQueryClient({
    baseUrl: BASE,
    fetch: () => Promise.reject(new Error('offline')),
  });
}

function asked(input: RequestInfo | URL, init?: RequestInit): { method: string; path: string } {
  const request = input instanceof Request ? input : new Request(input, init);
  return {
    method: request.method,
    path: new URL(request.url).pathname.replace(/^\/api/, ''),
  };
}

/** A signed-in client whose server answers each path from `answers`, and
 *  anything else with a 404. Each request lands in `heard` as `METHOD /path`. */
export function answeringClient(answers: Readonly<Record<string, unknown>>, heard: string[] = []) {
  return createQueryClient({
    baseUrl: BASE,
    fetch: (input: RequestInfo | URL, init?: RequestInit) => {
      const { method, path } = asked(input, init);
      heard.push(`${method} ${path}`);
      const body = answers[path];
      return Promise.resolve(
        body === undefined ? Response.json({}, { status: 404 }) : Response.json(body),
      );
    },
  });
}

function AnchorLink({ to, params, search, ...host }: AdminTarget & ViewProps) {
  const anchor = { href: targetHref({ to, params, search }) };
  return <View {...host} {...anchor} />;
}

interface StageOptions {
  client?: ReturnType<typeof offlineClient>;
  user?: User | null;
  opened?: AdminTarget[];
}

/** A console page under test: an offline client, English words, and links that
 *  render as anchors and record what a press opens. */
export function ConsoleStage({
  children,
  client,
  user = null,
  opened,
}: Readonly<StageOptions & { children: ReactNode }>) {
  const [stage] = useState(() => ({
    client: client ?? offlineClient(),
    queries: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    platform: {
      Link: AnchorLink,
      open: (target: AdminTarget) => {
        opened?.push(target);
      },
    },
  }));
  const host = useMemo(() => ({ client: stage.client, user, apiBase: BASE }), [stage.client, user]);
  return (
    <QueryClientProvider client={stage.queries}>
      <AdminHostProvider value={host}>
        <AdminPlatformContext value={stage.platform}>
          <I18nProvider locale="en">{children}</I18nProvider>
        </AdminPlatformContext>
      </AdminHostProvider>
    </QueryClientProvider>
  );
}
