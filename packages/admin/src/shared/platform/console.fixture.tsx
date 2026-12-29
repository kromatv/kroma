import { type Permission, User } from '@kromatv/client/accounts';
import { createQueryClient } from '@kromatv/client/query';
import { AdminHostProvider } from '@kromatv/module-sdk';
import { I18nProvider } from '@kromatv/ui';
import { layout } from '@kromatv/ui/testing';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import { type ReactNode, useMemo, useState } from 'react';
import { View, type ViewProps } from 'react-native';
import {
  type AdminPlatform,
  AdminPlatformContext,
  type CurrentProps,
  type AdminTarget,
  type LinkHandOver,
  type PickedFile,
} from '#admin/shared/platform/admin-platform';
import { pathShows, targetHref } from '#admin/shared/platform/admin-target';

const BASE = 'http://kroma.test';

/** The account of the person at the console, with these permissions. */
export const signedIn = (permissions: readonly Permission[]) =>
  User.parse({
    id: 'u-0',
    email: 'owner@example.test',
    username: 'owner',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });

/** A signed-in client that reaches no server: every request it makes fails. */
export function offlineClient() {
  return createQueryClient({
    baseUrl: BASE,
    fetch: () => Promise.reject(new Error('offline')),
  });
}

interface Asked {
  method: string;
  path: string;
  query: string;
}

function asked(input: RequestInfo | URL, init?: RequestInit): Asked {
  const request = input instanceof Request ? input : new Request(input, init);
  const url = new URL(request.url);
  return {
    method: request.method,
    path: url.pathname.replace(/^\/api/, ''),
    query: url.search,
  };
}

function sentBody(input: RequestInfo | URL, init?: RequestInit): Promise<unknown> {
  const request = input instanceof Request ? input : new Request(input, init);
  return request.text().then((text): unknown => (text ? JSON.parse(text) : undefined));
}

function answer(body: unknown): Response {
  if (body instanceof Response) {
    return body.clone();
  }
  return body === undefined ? Response.json({}, { status: 404 }) : Response.json(body);
}

/** A signed-in client whose server answers each request from `answers`, keyed
 *  `METHOD /path?query`, `METHOD /path` or, for any method and query, `/path`,
 *  and anything else with a 404. An answer that is a `Response` goes out as it
 *  is, and one that is a function is called with the JSON body the request
 *  sent and answers with what it returns, now or later. Each request lands in `heard` as
 *  `METHOD /path`; `authToken` is the session its event sockets present. */
export function answeringClient(
  answers: Readonly<Record<string, unknown>>,
  heard: string[] = [],
  authToken?: string,
) {
  return createQueryClient({
    baseUrl: BASE,
    authToken,
    fetch: (input: RequestInfo | URL, init?: RequestInit) => {
      const { method, path, query } = asked(input, init);
      const said = `${method} ${path}`;
      heard.push(said);
      const found = answers[`${said}${query}`] ?? answers[said] ?? answers[path];
      if (typeof found === 'function') {
        return sentBody(input, init)
          .then((body): unknown => found(body))
          .then(answer);
      }
      return Promise.resolve(answer(found));
    },
  });
}

function AnchorLink({ to, params, search, ...host }: AdminTarget & ViewProps) {
  const anchor = { href: targetHref({ to, params, search }) };
  return <View {...host} {...anchor} />;
}

interface StageOptions {
  client?: ReturnType<typeof offlineClient>;
  shown?: string;
  user?: User | null;
  opened?: AdminTarget[];
  pages?: string[];
  handed?: string[];
  handOver?: LinkHandOver['kind'];
  picked?: Blob;
  file?: PickedFile;
  saved?: PickedFile[];
  onRefreshModules?: () => void;
  modulePanels?: AdminPlatform['ModulePanels'];
}

function stageFiles({
  picked,
  file,
  saved,
}: StageOptions): Pick<AdminPlatform, 'pickImage' | 'pickFile' | 'saveFile'> {
  return {
    pickImage: () => Promise.resolve(picked ?? null),
    pickFile: () => Promise.resolve(file ?? null),
    saveFile: (data, name) => {
      saved?.push({ name, data });
      return Promise.resolve(saved !== undefined);
    },
  };
}

function stageModules({
  onRefreshModules,
  modulePanels = () => null,
}: StageOptions): Pick<AdminPlatform, 'refreshModules' | 'ModulePanels'> {
  return {
    refreshModules: () => {
      onRefreshModules?.();
      return Promise.resolve();
    },
    ModulePanels: modulePanels,
  };
}

function stageCurrent(shown: string): AdminPlatform['Current'] {
  return function StageCurrent({ link: { exact, ...target }, children }: Readonly<CurrentProps>) {
    return children(
      pathShows(shown, { href: targetHref({ ...target, search: undefined }), exact }),
    );
  };
}

/** The shell's services under test: links that record what a press opens,
 *  the page at `shown` as the one being shown, pages of other sites that land
 *  in `pages`, a hand-over that records what it was given, choosers that
 *  answer `picked` and `file`, or nothing, a save that records into `saved`,
 *  or is declined when there is none, a leave guard that holds nobody, a
 *  refresh of the modules that tells `onRefreshModules`, and module panels
 *  drawn by `modulePanels`, or none. */
export function stagePlatform({
  opened,
  pages,
  handed,
  handOver = 'copy',
  shown = '/',
  ...rest
}: StageOptions): AdminPlatform {
  return {
    Link: AnchorLink,
    open: (target) => {
      opened?.push(target);
    },
    openPage: (url) => {
      pages?.push(url);
    },
    Current: stageCurrent(shown),
    handOver: {
      kind: handOver,
      run: (text) => {
        handed?.push(text);
        return Promise.resolve(true);
      },
    },
    origin: BASE,
    ...stageFiles(rest),
    LeaveGuard: () => null,
    ...stageModules(rest),
  };
}

/** A console page under test: an offline client, English words, links that
 *  render as anchors and record what a press opens, and a hand-over that
 *  records what it was given. */
export function ConsoleStage({
  children,
  client,
  user = null,
  ...platform
}: Readonly<StageOptions & { children: ReactNode }>) {
  const [stage] = useState(() => ({
    client: client ?? offlineClient(),
    queries: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    platform: stagePlatform(platform),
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

/** Gives every box under `page` a `width` x 600 size (1000 wide unless told),
 *  as a first layout pass would, so what waits on its own measure (a kit
 *  `Grid`) draws its cells. */
export function measureEveryBox(page: ParentNode, width = 1000) {
  act(() => {
    for (const node of page.querySelectorAll('*')) {
      if (Reflect.get(node, '__reactLayoutHandler')) {
        layout(node, { width, height: 600 });
      }
    }
  });
}
