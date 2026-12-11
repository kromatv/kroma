// @vitest-environment jsdom

import type { SignInMethod } from '@kromatv/client/accounts';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPreview } from './login-preview.component';

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

afterEach(cleanup);

const inputHost = createInputTestHost();

const KEYBOARD = { entry: { physicalKeyboard: true } };

const PASSWORD: SignInMethod = { id: 'password', kind: 'password' };
const HOME: SignInMethod = { id: 'p0', kind: 'oidc', label: 'Home', icon: 'home' };

function preview(methods: SignInMethod[]) {
  return inputHost.render(
    <I18nProvider locale="en">
      <KitProvider config={KEYBOARD}>
        <LoginPreview methods={{ methods }} />
      </KitProvider>
    </I18nProvider>,
  );
}

function follows(earlier: string, later: string): boolean {
  const first = screen.getByText(earlier);
  return Boolean(first.compareDocumentPosition(screen.getByText(later)) & 4);
}

describe("the web sign-in screen in the admin's preview", () => {
  it('leads with the password form the server lists first, and offers the provider under the rule', () => {
    preview([PASSWORD, HOME]);

    expect(screen.getByPlaceholderText('Email or username')).toBeTruthy();
    expect(follows('Sign in', 'or')).toBe(true);
    expect(follows('or', 'Continue with Home')).toBe(true);
  });

  it('leads with the provider the server lists first, and draws no rule with the form off', () => {
    preview([HOME]);

    expect(screen.getByText('Continue with Home')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Email or username')).toBeNull();
    expect(screen.queryByText('or')).toBeNull();
  });

  it('can be neither pressed nor typed into', () => {
    const { container } = preview([PASSWORD, HOME]);

    expect(container.querySelector('[inert]')?.textContent).toContain('Continue with Home');
    expect(screen.getByPlaceholderText('Password').hasAttribute('readonly')).toBe(true);
  });
});
