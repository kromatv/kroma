import type { TimeFormat } from '@kromatv/client/accounts';
import { useFormat } from '@kromatv/ui';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const session: { user: { timeFormat: TimeFormat | null } | null } = { user: null };
vi.mock('#mobile/lib/session', () => ({ useSession: () => session }));
vi.mock('#mobile/lib/i18n', () => ({ useI18n: () => ({ locale: 'en' }) }));
vi.mock('#mobile/lib/phone-time-format.hook', () => ({ usePhoneTimeFormat: () => '24h' }));

const { KitLanguage } = await import('./kit-language.component');

function Evening() {
  return <>{useFormat().time(new Date(2026, 0, 2, 20, 15).getTime())}</>;
}

const evening = () =>
  render(
    <KitLanguage>
      <Evening />
    </KitLanguage>,
  ).container.textContent;

describe('the times of the phone app', () => {
  it('follow the account signed in', () => {
    session.user = { timeFormat: '12h' };

    expect(evening()).toMatch(/^8:15\sPM$/);
  });

  it('follow the phone for an account on Automatic', () => {
    session.user = { timeFormat: null };

    expect(evening()).toBe('20:15');
  });

  it('follow the phone before anyone signs in', () => {
    session.user = null;

    expect(evening()).toBe('20:15');
  });
});
