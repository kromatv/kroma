import { act, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import type { MovieView } from '#web/shared/lib/connection/api';

/** The catalog/session surface the `useWebSubtitles` suites stub out. */
export const H = {
  genLangs: [] as { code: string; label: string }[],
  generations: [] as { id: string; status: string }[],
  user: null as { subtitleLanguage?: string | null } | null,
  downloadedSubtitles: vi.fn(),
  subtitleCapabilities: vi.fn(),
  deleteSubtitle: vi.fn(),
  generateSubtitle: vi.fn(),
  resolveArt: vi.fn((u: string): string | null => u),
  cancel: vi.fn(),
  refresh: vi.fn(),
  lastGenOpts: null as { onComplete: (subId: string) => void } | null,
  updateUser: vi.fn(),
  updateAccount: vi.fn(() => Promise.resolve({})),
};

function kromaClientStub() {
  return {
    subtitles: {
      downloaded: H.downloadedSubtitles,
      capabilities: H.subtitleCapabilities,
      delete: H.deleteSubtitle,
      generate: H.generateSubtitle,
    },
    media: { artwork: { resolve: H.resolveArt } },
  };
}

// The language matcher stays real; only the catalog-facing bits are stubbed.
vi.doMock('@kromatv/client/subtitles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/client/subtitles')>()),
  get GEN_LANGS() {
    return H.genLangs;
  },
}));

vi.doMock('@kromatv/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/core')>()),
  langName: (_t: unknown, code: string | null | undefined) => (code ? code.toUpperCase() : null),
}));

vi.doMock('@kromatv/ui', () => ({
  useSubtitleGenerations: (
    _client: unknown,
    _itemId: string,
    opts: { onComplete: (subId: string) => void },
  ) => {
    H.lastGenOpts = opts;
    return { generations: H.generations, cancel: H.cancel, refresh: H.refresh };
  },
}));

vi.doMock('#web/shared/lib/connection/api', () => ({ kromaClient: kromaClientStub }));
vi.doMock('#web/shared/lib/providers/web-runtime', async (importOriginal) => {
  const { runtimeModule } = await import('#web/shared/lib/providers/web-runtime.fixture');
  return runtimeModule(await importOriginal(), kromaClientStub());
});

vi.doMock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({
    user: H.user,
    updateUser: H.updateUser,
    client: { accounts: { update: H.updateAccount } },
  }),
}));

export const { useWebSubtitles } =
  await import('#web/features/playback/subtitles/use-web-subtitles.hook');

export const t: Parameters<typeof useWebSubtitles>[1] = (key: string, _vars?: unknown) => key;

export function movie(subs: MovieView['subs']): MovieView {
  return { id: 'movie-1', subs } as MovieView;
}

export async function settle() {
  await act(async () => {
    await new Promise<void>((r) => setTimeout(r, 0));
  });
}

/** Registers the per-test reset every `useWebSubtitles` suite shares. */
export function installHarness(): void {
  beforeEach(() => {
    vi.resetAllMocks();
    H.user = null;
    H.genLangs = [
      { code: 'fr', label: 'Français' },
      { code: 'en', label: 'English' },
    ];
    H.generations = [];
    H.resolveArt.mockImplementation((u: string) => u);
    H.downloadedSubtitles.mockResolvedValue([]);
    H.subtitleCapabilities.mockResolvedValue(null);
    H.deleteSubtitle.mockResolvedValue(undefined);
    H.generateSubtitle.mockResolvedValue(undefined);
    H.updateAccount.mockResolvedValue({});
  });
  afterEach(() => cleanup());
}
