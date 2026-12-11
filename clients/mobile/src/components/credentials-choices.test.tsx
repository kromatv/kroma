// @vitest-environment jsdom

import type { SignInMethod } from '@kromatv/client/accounts';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, vars?: { provider?: string }) =>
    vars?.provider ? `${key} ${vars.provider}` : key,
}));

const { CredentialsChoices } = await import('./credentials-choices.component');

afterEach(cleanup);

const inputHost = createInputTestHost();

const KEYBOARD = { entry: { physicalKeyboard: true } };
const PASSWORD: SignInMethod = { id: 'password', kind: 'password' };
const HOME: SignInMethod = { id: 'p0', kind: 'oidc', label: 'Home', icon: 'home' };
const WORK: SignInMethod = { id: 'p1', kind: 'oidc', label: 'Work', icon: 'building' };
const still = () => undefined;

interface Shown {
  methods: SignInMethod[];
  typing?: boolean;
  inert?: boolean;
  onProvider?: (provider: { label: string }) => void;
}

function choices({ methods, typing = true, inert = false, onProvider }: Shown) {
  const entry = {
    identity: null,
    identifier: '',
    password: '',
    busy: false,
    onIdentifier: still,
    onPassword: still,
    onSubmit: still,
  };
  inputHost.render(
    <KitProvider config={KEYBOARD}>
      <CredentialsChoices
        methods={{ methods }}
        typing={typing}
        entry={entry}
        providerBusy={false}
        resolveImage={() => null}
        inert={inert}
        {...(onProvider ? { onProvider } : null)}
      />
    </KitProvider>,
  );
}

function follows(earlier: string, later: string): boolean {
  const first = screen.getByText(earlier);
  return Boolean(first.compareDocumentPosition(screen.getByText(later)) & 4);
}

describe("the phone's sign-in choices", () => {
  it('puts the providers first when the server lists one first, under the rule from the form', () => {
    choices({ methods: [HOME, PASSWORD, WORK], onProvider: still });

    expect(follows('auth.continueWith Home', 'auth.continueWith Work')).toBe(true);
    expect(follows('auth.continueWith Work', 'auth.or')).toBe(true);
    expect(follows('auth.or', 'auth.login')).toBe(true);
  });

  it('hands the provider pressed to the screen', () => {
    const pressed: string[] = [];
    choices({ methods: [HOME], onProvider: (provider) => pressed.push(provider.label) });

    inputHost.clearPressGuard();
    fireEvent.click(screen.getByText('auth.continueWith Home'));

    expect(pressed).toEqual(['Home']);
  });

  it('draws no provider that nothing would answer, and no field until typing', () => {
    choices({ methods: [HOME, PASSWORD], typing: false });

    expect(screen.queryByText('auth.continueWith Home')).toBeNull();
    expect(screen.queryByPlaceholderText('auth.password')).toBeNull();
  });

  it('takes the focus to the first field when the form leads', () => {
    choices({ methods: [PASSWORD, HOME], onProvider: still });

    expect(document.activeElement?.getAttribute('placeholder')).toBe('auth.emailOrUsername');
  });

  it('takes no focus when drawn for a look only', () => {
    choices({ methods: [PASSWORD, HOME], onProvider: still, inert: true });

    expect(screen.getByPlaceholderText('auth.emailOrUsername')).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
  });
});
