import { afterEach, beforeEach, vi } from 'vitest';

export const sessionToken = vi.fn(() => 'tok' as string | null);
export const createEventBus = vi.fn(() => ({ on: vi.fn(), emit: vi.fn() }));
export const t = vi.fn((key: string, vars?: unknown) => `t:${key}:${JSON.stringify(vars)}`);
export const locale = { value: 'en' };
export const navigate = vi.fn();
export const registry = {
  start: vi.fn((hostBase: unknown, _skipSetup?: ReadonlySet<string>) =>
    Promise.resolve({ ...(hostBase as object), getModuleApi: () => undefined }),
  ),
};
export const loadRuntimeRemotes = vi.fn(() => Promise.resolve(undefined));
export const auth = {
  user: null as { id: string; permissions?: string[] } | null,
  client: {
    baseUrl: 'https://kroma.test',
    authHeaders() {
      const token = sessionToken();
      return token ? { Authorization: `Bearer ${token}` } : {};
    },
  },
};

export const listModules = vi.fn(async () => {
  const res = await fetchMock(`${auth.client.baseUrl}/api/modules`, {
    headers: auth.client.authHeaders(),
  });
  if (!res.ok) {
    throw new Error(`GET /api/modules failed (${res.status})`);
  }
  return res.json();
});

export function base() {
  const call = registry.start.mock.calls.at(-1);
  if (!call) {
    throw new Error('the registry was never started');
  }
  return call[0] as {
    api: { get(path: string): Promise<unknown>; listModules(): Promise<unknown> };
    auth: { userId: string | null; can(capability: string): boolean };
    i18n: { t(key: string, vars?: unknown): string; locale: string };
    nav: { navigate(to: string): void };
    bus: unknown;
  };
}

export const fetchMock = vi.fn();

export const answers = (body: unknown, ok = true, status = 200) =>
  fetchMock.mockResolvedValue({ ok, status, json: () => Promise.resolve(body) });

vi.doMock('@kromatv/module-sdk', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createEventBus,
}));
vi.doMock('@kromatv/ui', () => ({
  useT: () => t,
  useLocale: () => locale.value,
}));
vi.doMock('@tanstack/react-router', () => ({ useNavigate: () => navigate }));
vi.doMock('#web/modules/registry', () => ({
  createModuleRuntime: () => ({
    registry,
    bus: createEventBus(),
    remotes: { loadRuntimeRemotes },
    listModules,
    retain: () => () => {},
  }),
}));
vi.doMock('#web/shared/lib/connection/api', () => ({ apiBase: () => 'https://kroma.test' }));
vi.doMock('#web/shared/lib/providers/auth', () => ({ useAuth: () => auth }));

export const { useModuleHost } = await import('./host.hook');

/** Registers the per-test reset every `useModuleHost` suite shares. */
export function installHarness(): void {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user = { id: 'u1' };
    locale.value = 'en';
    sessionToken.mockReturnValue('tok');
    registry.start.mockImplementation((b: unknown) =>
      Promise.resolve({ ...(b as object), getModuleApi: () => undefined }),
    );
    answers([]);
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });
}
