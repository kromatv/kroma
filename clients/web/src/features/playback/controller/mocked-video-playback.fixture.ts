import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import {
  fakeVideo,
  H,
  kromaClientStub,
  movie,
} from '#web/features/playback/controller/use-video-playback.fixture';

vi.doMock('@kromatv/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/core')>()),
  audioTracksOf: () => H.tracks,
  capabilities: () => ({}),
  MSE_CAPS: H.mseCaps,
  SAFARI_CAPS: H.safariCaps,
  masterNeedsAac: H.masterNeedsAac,
  selectEngine: () => H.decision,
}));
vi.doMock('#web/features/playback/element/media-events', () => ({
  bindMediaEvents: vi.fn(() => () => {}),
}));
vi.doMock('#web/features/playback/engine/video-engine', () => ({
  attachMediaSource: vi.fn(() => () => {}),
}));
vi.doMock('#web/shared/lib/connection/api', () => ({ kromaClient: kromaClientStub }));
vi.doMock('#web/shared/lib/providers/web-runtime', async (importOriginal) => {
  const { runtimeModule } = await import('#web/shared/lib/providers/web-runtime.fixture');
  return runtimeModule(await importOriginal(), kromaClientStub());
});
vi.doMock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ client: H.client, user: H.user }),
}));

/** The hook over a stubbed engine, media element, client and account; `H` is what they answer. */
export const { useVideoPlayback } =
  await import('#web/features/playback/controller/use-video-playback.hook');
export const { attachMediaSource } = await import('#web/features/playback/engine/video-engine');
export const { bindMediaEvents } = await import('#web/features/playback/element/media-events');

export function renderPlayback(item = movie()) {
  const view = renderHook(() => useVideoPlayback(item));
  const v = fakeVideo();
  Reflect.set(view.result.current.videoRef, 'current', v);
  return { ...view, v };
}
