import type { CastProviderProps } from '@kromatv/ui';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => {
  const given: { cast: Omit<CastProviderProps, 'children'> | null } = { cast: null };
  const session: { status: string; user: { id: string } | null; client: object | null } = {
    status: 'signedIn',
    user: { id: 'ana' },
    client: {},
  };
  return { given, session, bridge: {}, refresh: vi.fn(), alert: vi.fn() };
});

vi.mock('@kromatv/app', () => ({ usePositionsRefresh: () => phone.refresh }));
vi.mock('@kromatv/lan-beacon', () => ({ lanBeacon: null }));
vi.mock('@kromatv/ui', () => ({
  CastProvider: ({ children, ...cast }: CastProviderProps) => {
    phone.given.cast = cast;
    return children;
  },
}));
vi.mock('expo-device', () => ({ modelName: 'iPhone 17' }));
vi.mock('react-native', () => ({ Alert: { alert: phone.alert }, Platform: { OS: 'ios' } }));
vi.mock('#mobile/lib/google-cast/use-google-cast-bridge.hook', () => ({
  useGoogleCastBridge: () => phone.bridge,
}));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => phone.session }));
vi.mock('#mobile/lib/tv-reach', () => ({ tvReach: 'lan' }));

const { PhoneCast } = await import('./phone-cast.component');

beforeEach(() => {
  phone.session = { status: 'signedIn', user: { id: 'ana' }, client: {} };
});

describe('casting from the phone', () => {
  it('casts as the person signed in, under the name of the phone', () => {
    render(<PhoneCast>screen</PhoneCast>);

    expect(screen.getByText('screen')).toBeTruthy();
    expect(phone.given.cast).toMatchObject({
      client: phone.session.client,
      enabled: true,
      deviceName: 'iPhone 17',
      googleCast: phone.bridge,
      userId: 'ana',
    });
  });

  it('casts for nobody before a sign-in', () => {
    phone.session = { status: 'signedOut', user: null, client: null };

    render(<PhoneCast>screen</PhoneCast>);

    expect(phone.given.cast).toMatchObject({ client: null, enabled: false, userId: null });
  });

  it('reads the positions again once a title on the TV rests', () => {
    render(<PhoneCast>screen</PhoneCast>);

    phone.given.cast?.onRest?.();

    expect(phone.refresh).toHaveBeenCalledOnce();
  });

  it('says that an administrator stopped the title, and what they wrote', () => {
    render(<PhoneCast>screen</PhoneCast>);

    phone.given.cast?.onStopped?.('Bedtime');

    expect(phone.alert).toHaveBeenCalledExactlyOnceWith('player.stoppedDefault', 'Bedtime');
  });
});
