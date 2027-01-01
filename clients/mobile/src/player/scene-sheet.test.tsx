import type { OnScreenData } from '@kromatv/ui';
import { onScreen } from '@kromatv/ui/testing';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

interface PanelProps {
  visible: boolean;
  onRequestClose: () => void;
  children: ReactNode;
}

const panel = vi.hoisted<{ leave: () => void }>(() => ({ leave: () => undefined }));

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/components/ui', () => ({
  SheetClose: () => null,
  SheetTitle: ({ children }: { children: ReactNode }) => <h2>{children}</h2>,
}));
vi.mock('./player-panel.component', () => ({
  PlayerPanel: ({ visible, onRequestClose, children }: PanelProps) => {
    panel.leave = onRequestClose;
    return visible ? children : null;
  },
}));

const { SceneSheet } = await import('./scene-sheet.component');

const FILM: OnScreenData = {
  cast: [
    { id: '1', name: 'Ada', character: 'Vane', seen: [{ startMs: 60_000, endMs: 240_000 }] },
    { id: '2', name: 'June', seen: [{ startMs: 600_000, endMs: 660_000 }] },
  ],
  songs: [{ title: 'Last Ferry', startMs: 900_000, endMs: 960_000 }],
};

const TILE = {
  width: 160,
  height: 90,
  sheet: 'sheet.jpg',
  sheetWidth: 800,
  sheetHeight: 180,
  offsetX: 0,
  offsetY: 0,
  scale: 1,
};

function sheet(over: Partial<ComponentProps<typeof SceneSheet>> = {}) {
  const calls = { onSeek: vi.fn(), onClose: vi.fn(), onPerson: vi.fn() };
  render(
    onScreen(
      <SceneSheet visible data={FILM} cur={120} tileFor={() => null} {...calls} {...over} />,
    ),
  );
  return calls;
}

const rows = () => screen.queryAllByRole('button').map((row) => row.textContent);
const press = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('who is on screen, on the phone', () => {
  it('lists this moment, then the rest of the cast and the songs', () => {
    sheet();

    expect(rows()).toEqual(['ADAdaVane', 'JUJune', 'Last Ferry15:00']);
  });

  it('says that nobody is known at a moment that has no one', () => {
    sheet({ cur: 1_200 });

    expect(screen.getByText('player.onScreenNobody')).toBeTruthy();
  });

  it('goes to a song and closes', () => {
    const { onSeek, onClose } = sheet();

    press(/Last Ferry/);

    expect(onSeek).toHaveBeenCalledWith(900);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('goes to a scene of somebody, shown with its picture', () => {
    const { onSeek } = sheet({ tileFor: () => TILE });
    press(/June/);

    press(/10:00/);

    expect(onSeek).toHaveBeenCalledWith(600);
  });

  it('opens the page of somebody', () => {
    const { onPerson } = sheet();
    press(/Ada/);

    press(/player.onScreenPage/);

    expect(onPerson).toHaveBeenCalledWith(FILM.cast[0]);
  });

  it('offers no page while people watch together', () => {
    sheet({ onPerson: undefined });

    press(/Ada/);

    expect(screen.queryByText('player.onScreenPage')).toBeNull();
  });

  it('goes back from somebody to the list, then closes', () => {
    const { onClose } = sheet();
    press(/Ada/);

    act(() => panel.leave());
    const listed = rows();
    act(() => panel.leave());

    expect(listed).toContain('JUJune');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
