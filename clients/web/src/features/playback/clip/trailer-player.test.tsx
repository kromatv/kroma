// @vitest-environment jsdom
import type { Trailer, TrailerPreparation } from '@kromatv/client/trailers';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TrailerPlayer } from '#web/features/playback/clip/trailer-player.component';
import { WebRuntimeProvider } from '#web/shared/lib/providers/web-runtime';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';

const inputHost = createInputTestHost();

const TRAILER: Trailer = {
  video: 'qu5n7RALVpE',
  name: 'Official Trailer',
  language: 'en',
  version: 'subtitled',
  kind: 'trailer',
  official: true,
  publishedAt: null,
};

async function open(status: TrailerPreparation['status']) {
  const onClose = vi.fn();
  const runtime = createWebTestRuntime({
    trailers: {
      prepare: async () => ({ status }),
      streamUrl: (kind: string, tmdbId: number, video: string) =>
        `stream://${kind}/${tmdbId}/${video}`,
    },
  });
  const { container } = inputHost.render(
    <KitProvider>
      <I18nProvider locale="en">
        <WebRuntimeProvider value={runtime}>
          <TrailerPlayer
            kind="movie"
            tmdbId={1061474}
            trailer={TRAILER}
            title="Superman"
            onClose={onClose}
          />
        </WebRuntimeProvider>
      </I18nProvider>
    </KitProvider>,
  );
  await act(async () => undefined);
  return {
    onClose,
    source: () => container.querySelector('video')?.getAttribute('src'),
  };
}

beforeEach(() => {
  inputHost.clearPressGuard();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue();
});
afterEach(cleanup);

describe('TrailerPlayer', () => {
  it('holds the stage while the server is still fetching the trailer', async () => {
    const { source } = await open('preparing');

    expect(screen.getByText('Getting the trailer ready…')).toBeTruthy();
    expect(source()).toBeNull();
  });

  it('plays the file the server prepared, under the title and the version', async () => {
    const { source } = await open('ready');

    expect(source()).toBe('stream://movie/1061474/qu5n7RALVpE');
    expect(screen.getAllByText('Superman').length).toBeGreaterThan(0);
    expect(screen.getByText('Trailer (subtitled)')).toBeTruthy();
    expect(screen.queryByText('Getting the trailer ready…')).toBeNull();
  });

  it('offers YouTube, or the way back, when the trailer cannot be had', async () => {
    const { source, onClose } = await open('failed');
    const [, back] = screen.getAllByRole('button', { name: 'Back' });

    fireEvent.click(back ?? document.body);

    expect(source()).toBeNull();
    expect(screen.getByRole('link', { name: 'Watch on YouTube' })).toBeTruthy();
    expect(onClose).toHaveBeenCalled();
  });
});
