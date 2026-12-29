import { mediaItem } from '@kromatv/client/test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.hoisted(() => vi.fn());
const play = vi.hoisted(() => vi.fn());

vi.mock('expo-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/layout', () => ({ useGutters: () => ({ style: { paddingHorizontal: 20 } }) }));
vi.mock('#mobile/lib/play.hook', () => ({ usePlay: () => ({ play }) }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    media: { artwork: { backdropFor: () => null, posterFor: () => null } },
    query: {
      playback: {
        forYou: () => ({
          queryKey: ['for-you'],
          queryFn: async () => [mediaItem('itm_1', { title: 'Alien' })],
        }),
      },
    },
  }),
}));
vi.mock('#mobile/components/fade-image.component', () => ({ FadeImage: () => null }));

const { SuggestedTitles } = await import('./suggested-titles.component');

beforeEach(() => {
  push.mockReset();
  play.mockReset();
});

describe('the titles the search page suggests', () => {
  it('opens a title from its row and plays it from the button at its end', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SuggestedTitles />
      </QueryClientProvider>,
    );
    const row = await screen.findByRole('button', { name: 'Alien' });
    const button = screen.getByRole('button', { name: 'content.play, Alien' });

    fireEvent.click(button);
    const opened = push.mock.calls.length;
    fireEvent.click(row);

    expect(row.contains(button)).toBe(false);
    expect(play).toHaveBeenCalledWith('itm_1');
    expect(opened).toBe(0);
    expect(push).toHaveBeenCalledWith('/item/itm_1');
  });
});
