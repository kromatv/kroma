import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EasedStop } from './eased';

interface Drawn {
  stops: EasedStop[];
  fadesLeft: boolean;
  fadesRight: boolean;
}

const native = vi.hoisted(() => ({ available: true, drawn: vi.fn<(props: Drawn) => void>() }));
vi.mock('expo', () => ({
  requireOptionalNativeModule: () => (native.available ? {} : null),
  requireNativeView: () => (props: Drawn & { children: ReactNode }) => {
    native.drawn(props);
    return props.children;
  },
}));

beforeEach(() => {
  vi.resetModules();
  native.drawn.mockClear();
  native.available = true;
});

async function mask(ends: { start: boolean; end: boolean }) {
  const { RowMask } = await import('./row-mask.component.android');
  const { DirectionContext } = await import('#ui/lib/language/direction');
  render(
    <DirectionContext value="rtl">
      <RowMask fade={{ ...ends, reach: 32, ramp: 100 }} style={{ top: 8 }}>
        <Text>tiles</Text>
      </RowMask>
    </DirectionContext>,
  );
  return native.drawn.mock.lastCall?.[0];
}

describe('<RowMask> on Android', () => {
  it('tells the native view which side of the screen fades, and how', async () => {
    const drawn = await mask({ start: true, end: false });

    expect(drawn).toMatchObject({ fadesLeft: false, fadesRight: true });
    expect(drawn?.stops[0]).toEqual({ y: 32, left: 1 });
    expect(drawn?.stops.at(-1)).toEqual({ y: 132, left: 0 });
    expect(screen.getByText('tiles')).toBeTruthy();
  });

  it('draws the row as it is in an app built without that view', async () => {
    native.available = false;

    const drawn = await mask({ start: true, end: true });

    expect(drawn).toBeUndefined();
    expect(screen.getByText('tiles')).toBeTruthy();
  });
});
