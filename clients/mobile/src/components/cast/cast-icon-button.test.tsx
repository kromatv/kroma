// @vitest-environment jsdom

import type { CastReceiver } from '@kromatv/client/cast';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { type Ref, useImperativeHandle, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { television } from './television.fixture';

const cast = vi.hoisted((): { active: CastReceiver | null } => ({ active: null }));
const select = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());

interface SheetProps {
  ref: Ref<{ present: () => void; dismiss: () => void }>;
  onPick: (id: string | null) => void;
}

function Sheet({ ref, onPick }: Readonly<SheetProps>) {
  const [open, setOpen] = useState(false);
  useImperativeHandle(ref, () => ({
    present: () => setOpen(true),
    dismiss: () => setOpen(false),
  }));
  return open ? (
    <>
      <button type="button" onClick={() => onPick('tv-salon-01')}>
        Salon
      </button>
      <button type="button" onClick={() => onPick(null)}>
        this device
      </button>
    </>
  ) : null;
}

vi.mock('@kromatv/ui', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/ui')>()),
  useCast: () => ({ active: cast.active, select }),
}));
vi.mock('expo-router', () => ({ useRouter: () => ({ push }) }));
vi.mock('#mobile/components/cast/cast-sheet.component', () => ({ CastSheet: Sheet }));
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, vars?: Record<string, string>) =>
    [key, ...Object.values(vars ?? {})].join(' '),
}));

const { CastIconButton } = await import('./cast-icon-button.component');

afterEach(() => {
  cleanup();
  cast.active = null;
  select.mockClear();
  push.mockClear();
});

describe('CastIconButton', () => {
  it('opens the televisions, and the remote of the one picked', () => {
    render(<CastIconButton />);

    fireEvent.click(screen.getByRole('button', { name: 'cast.title' }));
    fireEvent.click(screen.getByText('Salon'));

    expect(select).toHaveBeenCalledExactlyOnceWith('tv-salon-01');
    expect(push).toHaveBeenCalledExactlyOnceWith('/cast');
    expect(screen.queryByText('Salon')).toBeNull();
  });

  it('stays on the page when this device is picked', () => {
    cast.active = television();
    render(<CastIconButton />);

    fireEvent.click(screen.getByRole('button', { name: 'cast.playingOn Salon' }));
    fireEvent.click(screen.getByText('this device'));

    expect(select).toHaveBeenCalledExactlyOnceWith(null);
    expect(push).not.toHaveBeenCalled();
    expect(screen.queryByText('this device')).toBeNull();
  });
});
