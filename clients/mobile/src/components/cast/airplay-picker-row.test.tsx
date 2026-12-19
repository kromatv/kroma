// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-video', () => ({
  VideoAirPlayButton: ({ onEndPresentingRoutes }: { onEndPresentingRoutes?: () => void }) => (
    <button type="button" onClick={onEndPresentingRoutes}>
      system picker
    </button>
  ),
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));

const { AirPlayPickerRow } = await import('./airplay-picker-row.component');

afterEach(cleanup);

describe('AirPlay in the player device list', () => {
  it('says what it reaches while nothing plays on it', () => {
    const { container } = render(
      <AirPlayPickerRow active={false} playing="Dune" onDone={vi.fn()} />,
    );

    expect(screen.getByText('player.airplay')).toBeTruthy();
    expect(screen.getByText('cast.airplayHint')).toBeTruthy();
    expect(screen.queryByText('Dune')).toBeNull();
    expect(container.querySelector('.tabler-icon-check')).toBeNull();
  });

  it('names the title an AirPlay screen plays, checked as the screen in use', () => {
    const { container } = render(<AirPlayPickerRow active playing="Dune" onDone={vi.fn()} />);

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(container.querySelector('.tabler-icon-check')).not.toBeNull();
  });

  it('covers the row with the system picker and is done once it closes', () => {
    const onDone = vi.fn();
    render(<AirPlayPickerRow active={false} playing="Dune" onDone={onDone} />);

    fireEvent.click(screen.getByText('system picker'));

    expect(onDone).toHaveBeenCalledOnce();
  });
});
