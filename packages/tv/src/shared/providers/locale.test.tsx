import { useFormat } from '@kromatv/ui';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface SignedIn {
  language?: string;
  timeFormat?: '12h' | '24h';
}

const auth: { user: SignedIn | null; updateUser: (patch: SignedIn) => void } = {
  user: null,
  updateUser: vi.fn(),
};
vi.mock('#tv/shared/providers/auth', () => ({ useAuth: () => auth }));

const { LocaleProvider } = await import('./locale.component');

function Evening() {
  return <>{useFormat().time(new Date(2026, 0, 2, 20, 15).getTime())}</>;
}

const evening = () =>
  render(
    <LocaleProvider client={null}>
      <Evening />
    </LocaleProvider>,
  ).container.textContent;

describe('the language and the clock of a television', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { languages: ['en-US'], language: 'en-US' });
  });

  it('are the ones of the account signed in', () => {
    auth.user = { language: 'en', timeFormat: '24h' };

    expect(evening()).toBe('20:15');
  });

  it('are the ones of the television while nobody is', () => {
    auth.user = null;

    expect(evening()).toMatch(/^8:15\sPM$/);
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('gives an account without a language the one on screen', () => {
    auth.user = { timeFormat: '24h' };

    evening();

    expect(auth.updateUser).toHaveBeenCalledWith({ language: 'en' });
  });
});
