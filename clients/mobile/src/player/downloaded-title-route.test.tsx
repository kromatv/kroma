import type { ProgressEntry } from '@kromatv/client/media';
import { mediaItem } from '@kromatv/client/test';
import { ThemeProvider, useTheme } from '@kromatv/ui/kit';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DownloadEntry } from '#mobile/lib/downloads';
import { MOBILE, MOBILE_LIGHT } from '#mobile/lib/theme';

interface Opening {
  isPending: boolean;
  data?: ProgressEntry | null;
}

const phone = vi.hoisted(() => {
  const opening: Opening = { isPending: true };
  const params: { id: string; start?: string } = { id: 'heat' };
  return { opening, params, back: vi.fn() };
});

const HEAT = mediaItem('heat', { durationMs: 6_000_000 });
const DOWNLOAD: DownloadEntry = {
  itemId: HEAT.id,
  item: HEAT,
  fileUri: 'file:///heat.mp4',
  posterUrl: null,
  backdropUrl: null,
  sizeBytes: 1,
  downloadedAt: '2026-12-25T12:00:00Z',
};

vi.mock('#ui/lib/platform', () => ({ WEB: false }));
vi.mock('expo-router', () => ({
  useRouter: () => ({ canGoBack: () => true, back: phone.back }),
  useIsFocused: () => true,
  useLocalSearchParams: () => phone.params,
  Redirect: () => null,
}));
vi.mock('expo-status-bar', () => ({
  StatusBar: ({ style }: { style: string }) => <p>{`a ${style} clock`}</p>,
}));
vi.mock('expo-keep-awake', () => ({ useKeepAwake: () => undefined }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/offline/offline', () => ({ useServerReachable: () => false }));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({ stateFor: () => ({ status: 'done', entry: DOWNLOAD }) }),
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ query: { media: { item: () => ({}) } } }),
}));
vi.mock('#mobile/lib/progress', () => ({
  useOpeningPosition: (_id: string, { isStreamed }: { isStreamed: boolean }) =>
    isStreamed ? { isPending: true } : phone.opening,
}));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ isPending: true }) }));
vi.mock('#mobile/player/player-body.component', () => ({
  PlayerBody: ({
    startSec,
    localUri,
    onRetry,
  }: {
    startSec: number;
    localUri?: string;
    onRetry: (positionSec: number) => void;
  }) => {
    const [openedAt] = useState(startSec);
    return (
      <button title={useTheme().colors.bg} onClick={() => onRetry(42)}>
        {`${localUri} from ${openedAt}`}
      </button>
    );
  },
}));

const { default: PlayerRoute } = await import('#mobile/app/(app)/player/[id]');

beforeEach(() => {
  phone.params = { id: 'heat' };
  phone.opening = {
    isPending: false,
    data: { itemId: HEAT.id, positionMs: 600_000, durationMs: null, updatedAt: '' },
  };
});

describe('opening a downloaded title with the server out of reach', () => {
  it('plays the file from where the viewer left it', () => {
    render(<PlayerRoute />);

    expect(screen.getByText('file:///heat.mp4 from 600')).toBeTruthy();
  });

  it('waits, with a way back, until it knows where that is', () => {
    phone.opening = { isPending: true };

    render(<PlayerRoute />);
    fireEvent.click(screen.getByRole('button', { name: 'player.back' }));

    expect(screen.getByText('common.loading')).toBeTruthy();
    expect(phone.back).toHaveBeenCalledOnce();
  });

  it('plays from where the television left it when it comes back to the phone', () => {
    phone.params = { id: 'heat', start: '1200' };

    render(<PlayerRoute />);

    expect(screen.getByText('file:///heat.mp4 from 1200')).toBeTruthy();
  });

  it('opens a fresh player where the last one stopped when the person retries', () => {
    render(<PlayerRoute />);

    fireEvent.click(screen.getByRole('button'));

    expect(screen.getByText('file:///heat.mp4 from 42')).toBeTruthy();
  });

  it('stands on the dark ground when the rest of the app is light', () => {
    render(
      <ThemeProvider theme={MOBILE_LIGHT}>
        <PlayerRoute />
      </ThemeProvider>,
    );

    expect(screen.getByRole('button').title).toBe(MOBILE.colors.bg);
    expect(screen.getByText('a light clock')).toBeTruthy();
  });
});
