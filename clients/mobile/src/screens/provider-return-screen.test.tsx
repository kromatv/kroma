import { render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import ProviderReturn from './provider-return-screen.component';

const phone = vi.hoisted(() => ({
  session: { serverUrl: 'https://media.example', status: 'signedOut', adopt: () => undefined },
  router: { replace: () => undefined },
  settle: vi.fn(),
}));

vi.mock('expo-router', () => ({
  useRouter: () => phone.router,
  useLocalSearchParams: () => ({ flow: 'f1', code: 'c1' }),
}));
vi.mock('#mobile/lib/session', () => ({ useSession: () => phone.session }));
vi.mock('#mobile/components/sign-in-hooks', () => ({ useClientCache: () => vi.fn() }));
vi.mock('#mobile/lib/provider-sign-in', () => ({ authFor: vi.fn() }));
vi.mock('#mobile/lib/provider-return', () => ({ settleReturn: phone.settle }));

it.each([
  ['signedOut', false],
  ['signedIn', true],
])('hands over what the link carries once, for an account that is %s', (status, signedIn) => {
  phone.session = { ...phone.session, status };
  const { rerender } = render(<ProviderReturn />);
  phone.session = { ...phone.session, status: 'loading' };

  rerender(<ProviderReturn />);

  expect(phone.settle).toHaveBeenCalledOnce();
  expect(phone.settle).toHaveBeenCalledWith(
    expect.objectContaining({
      flow: 'f1',
      code: 'c1',
      serverUrl: 'https://media.example',
      signedIn,
      router: phone.router,
    }),
  );
});
