import { createInputTestHost } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ahead = vi.hoisted(() => ({ room: 0, setRoom: vi.fn() }));
vi.mock('#mobile/lib/downloads', () => ({ useDownloads: () => ({ ahead }) }));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, vars?: { size: string }) => (vars ? `${vars.size} GB` : key),
  useI18n: () => ({ locale: 'en' }),
}));

const { AheadLine } = await import('./ahead-line.component');
const { render } = createInputTestHost();

function open(room: number) {
  ahead.room = room;
  render(<AheadLine />);
  fireEvent.click(screen.getByRole('combobox'));
  return screen.getAllByRole('option');
}

beforeEach(() => {
  ahead.setRoom.mockClear();
});

describe('AheadLine', () => {
  it('offers to stay off or a few sizes', () => {
    const options = open(0).map((option) => option.textContent);

    expect(options).toEqual(['offline.aheadOff', '5 GB', '10 GB', '20 GB', '50 GB']);
  });

  it('gives the size pressed, as a number', () => {
    open(5)[3]?.click();

    expect(ahead.setRoom).toHaveBeenCalledWith(20);
  });

  it('turns it off', () => {
    open(5)[0]?.click();

    expect(ahead.setRoom).toHaveBeenCalledWith(0);
  });
});
