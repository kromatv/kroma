import { ThemeProvider } from '@kromatv/ui/kit';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MOBILE, MOBILE_KIDS_LIGHT, MOBILE_LIGHT } from './theme';

const phone = vi.hoisted(() => {
  const session: { status: string; user: { kids: boolean } | null } = {
    status: 'signedIn',
    user: { kids: false },
  };
  return { session };
});

vi.mock('#ui/lib/platform', () => ({ WEB: false }));
vi.mock('./session', () => ({ useSession: () => phone.session }));

const { useAppTheme } = await import('./app-theme.hook');

const inTheLightLook = {
  wrapper: ({ children }: { children: ReactNode }) => (
    <ThemeProvider theme={MOBILE_LIGHT}>{children}</ThemeProvider>
  ),
};

beforeEach(() => {
  phone.session = { status: 'signedIn', user: { kids: false } };
});

describe('the theme the pages stand on', () => {
  it('is the look the phone is in once a profile is signed in', () => {
    const { result } = renderHook(useAppTheme, inTheLightLook);

    expect(result.current).toBe(MOBILE_LIGHT);
  });

  it("is the Kids look on a child's profile", () => {
    phone.session = { status: 'signedIn', user: { kids: true } };

    const { result } = renderHook(useAppTheme, inTheLightLook);

    expect(result.current).toBe(MOBILE_KIDS_LIGHT);
  });

  it.each(['booting', 'signedOut'])('stays dark over the artwork while %s', (status) => {
    phone.session = { status, user: null };

    const { result } = renderHook(useAppTheme, inTheLightLook);

    expect(result.current).toBe(MOBILE);
  });
});
