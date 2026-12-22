// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthValue } from '#web/shared/lib/providers/auth-context';
import { person, press } from '#web/shared/lib/providers/page-stage.fixture';
import { BlurPreferenceProvider } from '#web/shared/lib/settings/blur-pref';
import { showPage } from '../accounts-stage.fixture';
import { AccountPage } from './account-page.component';

const onSection = vi.fn();
const revealed = vi.fn();

function reveal(this: Element, where?: boolean | ScrollIntoViewOptions) {
  revealed(this.textContent, where);
}

function open(
  props: Partial<ComponentProps<typeof AccountPage>> = {},
  auth: Partial<AuthValue> = { user: person('ana') },
) {
  const page = (
    <BlurPreferenceProvider>
      <AccountPage section="profile" onSection={onSection} {...props} />
    </BlurPreferenceProvider>
  );
  return showPage(page, { auth });
}

beforeEach(() => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));
  Element.prototype.scrollIntoView = reveal;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
});

describe('the account page', () => {
  it('says a visitor who is not signed in is signed out', async () => {
    await open({}, {});

    expect(screen.getByText('You are signed out.')).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it.each([
    { section: 'profile', tab: 'Profile', holds: ['Personal information'] },
    { section: 'preferences', tab: 'Preferences', holds: ['Interface language'] },
    {
      section: 'notifications',
      tab: 'Notifications',
      holds: ['Push on this device', 'Recent pushes'],
    },
    {
      section: 'security',
      tab: 'Security',
      holds: ['Passkeys', 'Profile lock', 'Update password'],
    },
    { section: 'devices', tab: 'Devices', holds: ['Where this account is signed in.'] },
  ] as const)('shows the $section section and no other', async ({ section, tab, holds }) => {
    await open({ section });

    expect(screen.getByRole('radio', { checked: true }).textContent).toBe(tab);
    expect(holds.filter((words) => screen.queryByText(words) === null)).toEqual([]);
    expect(screen.queryByText('Personal information') === null).toBe(section !== 'profile');
  });

  it('asks for the section whose tab is pressed', async () => {
    await open();

    await press('Security', 'radio');

    expect(onSection).toHaveBeenCalledExactlyOnceWith('security');
  });

  it('brings the tab of the section in sight on a strip too narrow for all', async () => {
    await open({ section: 'devices' });

    expect(revealed).toHaveBeenLastCalledWith('Devices', { block: 'nearest', inline: 'nearest' });
  });

  it('opens the new PIN at once when the address asks for one', async () => {
    await open({ section: 'security', pinAsked: true });

    expect(screen.getByText('Choose a 4-digit PIN')).toBeTruthy();
  });
});
