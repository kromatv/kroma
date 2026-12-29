import { MediaItem } from '@kromatv/client/media';
import { DEFAULT_SUB_APPEARANCE } from '@kromatv/ui';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { vi } from 'vitest';
import { dub, movie } from '#mobile/lib/downloads/media-item.fixture';

interface PanelProps {
  visible: boolean;
  onClose: () => void;
  onRequestClose: () => void;
  children: ReactNode;
}

export const trail: string[] = [];
const panel: { leave: () => void } = { leave: () => undefined };

/** The room the film plays in, if any. */
export const room = { live: false };

export const back = () => act(() => panel.leave());

const note =
  (what: string) =>
  (value?: unknown): void => {
    trail.push(value === undefined ? what : `${what} ${JSON.stringify(value)}`);
  };

const translate = (key: string, params?: { number?: number }) =>
  params?.number === undefined ? key : `${key} ${params.number}`;

vi.doMock('expo-router', () => ({ useRouter: () => ({ push: note('go to') }) }));
vi.doMock('#mobile/lib/i18n', () => ({ useT: () => translate }));
vi.doMock('#mobile/lib/lang-prefs.hook', () => ({
  useLangPrefs: () => ({ setAudio: note('keep audio'), setSubtitle: note('keep subtitle') }),
}));
vi.doMock('#mobile/player/room/player-room', () => ({ useInRoom: () => room.live }));
vi.doMock('#mobile/player/player-panel.component', () => ({
  PlayerPanel: (props: PanelProps) => {
    panel.leave = props.onRequestClose;
    return props.visible ? <SheetWayOut close={props.onClose}>{props.children}</SheetWayOut> : null;
  },
}));

const { SheetWayOut } = await import('#mobile/components/ui');
const { TrackSheet } = await import('./track-sheet.component');

type Sheet = ComponentProps<typeof TrackSheet>;

export const FILM = MediaItem.parse({ ...movie([dub(0, 'fr'), dub(1, 'en')]), id: 'heat' });

export const engine: Sheet['engine'] = {
  offline: false,
  localAudio: [],
  audioIndex: 0,
  filter: 'off',
  quality: 'auto',
  rate: 1,
  setAudio: note('audio'),
  setFilter: note('filter'),
  setQuality: note('quality'),
  setRate: note('rate'),
};

export const subs: Sheet['subs'] = {
  tracks: [
    { index: 2, language: 'fr', url: 'a', label: 'French' },
    { index: 5, language: null, url: 'b', label: 'Unknown' },
  ],
  active: 2,
  loading: false,
  failed: new Set(),
  pick: note('subtitle'),
  cueAt: () => '',
  pictures: null,
};

function sheetOf(props: Partial<Sheet>) {
  return (
    <TrackSheet
      visible
      onClose={() => note('close')()}
      engine={engine}
      subs={subs}
      item={FILM}
      appearance={DEFAULT_SUB_APPEARANCE}
      onAppearance={note('appearance')}
      statsOn={false}
      onToggleStats={() => note('stats')()}
      {...props}
    />
  );
}

export function open(props: Partial<Sheet> = {}) {
  const { rerender } = render(sheetOf(props));
  return { change: (next: Partial<Sheet>) => rerender(sheetOf({ ...props, ...next })) };
}

export const press = (text: string) => fireEvent.click(screen.getByText(text));

const written = () =>
  [...document.querySelectorAll('button, [role="button"], [role="switch"]')].filter(
    (row) => row.textContent !== '',
  );

export const rows = () => written().map((row) => row.textContent);

export const chosen = () =>
  written()
    .filter((row) => row.getAttribute('aria-selected') === 'true')
    .map((row) => row.textContent);
