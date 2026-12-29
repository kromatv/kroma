// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import type { RatingsCountry } from '@kromatv/client/accounts';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { forgetCommands, listedCommands } from '#web/shared/lib/commands/command-menu.fixture';
import type { ChoicePreference } from './preference-commands';
import { usePreferenceCommands } from './use-preference-commands.hook';

const choice = (value: string, label: string) => ({ value, label, pick: () => {} });

const language = (id: string, name: string): ChoicePreference => ({
  id,
  name,
  icon: 'language',
  keywords: '',
  current: 'none',
  choices: [choice('none', 'No preference'), choice('de', 'Deutsch')],
});

interface Mocks {
  kids: boolean;
  blur: boolean;
  setBlur: Mock;
  clips: boolean;
  chooseClips: Mock;
  blocker: string | null;
  subscribed: boolean;
  setSubscribed: Mock;
  ratings: RatingsCountry | undefined;
  choose: Mock;
  chooseClock: Mock;
  asked: unknown[];
}

const mocks: Mocks = vi.hoisted(() => ({
  kids: false,
  blur: true,
  setBlur: vi.fn(),
  clips: false,
  chooseClips: vi.fn(),
  blocker: null,
  subscribed: false,
  setSubscribed: vi.fn(),
  ratings: undefined,
  choose: vi.fn(),
  chooseClock: vi.fn(),
  asked: [],
}));
vi.mock('@kromatv/ui', async (original) => ({
  ...(await original<typeof import('@kromatv/ui')>()),
  useT: () => (key: string) => key,
  useLocale: () => 'en',
  usePreviewClips: () => ({ offered: mocks.clips, mode: 'silent', choose: mocks.chooseClips }),
}));
vi.mock('#web/features/accounts/use-language-preferences.hook', () => ({
  useLanguagePreferences: () => ({
    screen: language('locale', 'account.uiLanguage'),
    tracks: [
      language('audioLanguage', 'account.audioLanguage'),
      language('subtitleLanguage', 'account.subtitleLanguage'),
    ],
  }),
}));
vi.mock('#web/features/accounts/account/use-ratings-country.hook', async (original) => ({
  ...(await original<typeof import('#web/features/accounts/account/use-ratings-country.hook')>()),
  useRatingsCountry: (options: unknown) => {
    mocks.asked.push(options);
    return { ratings: mocks.ratings, choose: mocks.choose };
  },
}));
vi.mock('#web/features/accounts/account/use-time-format.hook', () => ({
  useTimeFormatPref: () => ({ value: '12h', choose: mocks.chooseClock }),
}));
vi.mock('#web/features/accounts/account/use-device-push.hook', () => ({
  useDevicePush: () => ({
    blocker: mocks.blocker,
    subscribed: mocks.subscribed,
    setSubscribed: mocks.setSubscribed,
  }),
}));
vi.mock('#web/features/accounts/account/use-notification-prefs.hook', () => ({
  useNotificationPrefs: () => ({ prefs: undefined, save: vi.fn() }),
}));
vi.mock('#web/shared/lib/settings/blur-pref', () => ({
  useBlurPreference: () => [mocks.blur, mocks.setBlur],
}));
vi.mock('#web/shared/lib/providers/use-kids-session.hook', () => ({
  useKidsSession: () => mocks.kids,
}));
vi.mock('#web/shared/lib/commands/command-menu', async () => ({
  useCommands: (await import('#web/shared/lib/commands/command-menu.fixture')).useFakeCommands,
}));

const labels = () => listedCommands().map((command) => command.label);
const row = (label: string) => listedCommands().find((command) => command.label === label);
const listOf = (label: string) => (row(label)?.items ?? []).flatMap((one) => (one ? [one] : []));

beforeEach(() => {
  mocks.kids = false;
  mocks.clips = false;
  mocks.blocker = null;
  mocks.subscribed = false;
  mocks.ratings = { country: null, household: 'CH', countries: ['DE'] };
  mocks.asked = [];
});

afterEach(() => {
  forgetCommands();
});

describe('the preferences in the command menu', () => {
  it('stand as one row each with nothing typed, in the order of the account page', () => {
    renderHook(() => usePreferenceCommands());

    expect(labels()).toEqual([
      'account.uiLanguage',
      'timeFormat.title',
      'settings.blur',
      'account.audioLanguage',
      'account.subtitleLanguage',
      'account.ratingsCountry',
      'push.title',
      'notifications.settings',
    ]);
  });

  it('are filed under the preferences', () => {
    renderHook(() => usePreferenceCommands());

    expect(listedCommands().every((command) => command.group === 'account.preferences')).toBe(true);
  });

  it('keep their values in a list of their own, out of the menu’s', () => {
    renderHook(() => usePreferenceCommands());

    expect(listOf('account.audioLanguage').map((value) => value.label)).toEqual([
      'No preference',
      'Deutsch',
    ]);
    expect(labels()).not.toContain('Deutsch');
  });

  it('leave a Kids session nothing, and ask the server nothing for it', () => {
    mocks.kids = true;

    renderHook(() => usePreferenceCommands());

    expect(listedCommands()).toEqual([]);
    expect(mocks.asked).toContainEqual({ enabled: false });
  });

  it('leave push out where the browser cannot receive it', () => {
    mocks.blocker = 'insecure';

    renderHook(() => usePreferenceCommands());

    expect(labels()).not.toContain('push.title');
  });

  it('say the clock in use, and save another', () => {
    renderHook(() => usePreferenceCommands());

    void listOf('timeFormat.title')[2]?.run?.();

    expect(row('timeFormat.title')?.meta).toBe('timeFormat.twelveHour');
    expect(mocks.chooseClock).toHaveBeenCalledExactlyOnceWith('24h');
  });

  it('turn the blur off when it is on', () => {
    renderHook(() => usePreferenceCommands());

    void row('settings.blur')?.run?.();

    expect(mocks.setBlur).toHaveBeenCalledWith(false);
  });

  it('choose how the preview clips play, once the account has them', () => {
    mocks.clips = true;
    renderHook(() => usePreferenceCommands());

    void listOf('settings.previewClips')
      .find((value) => value.label === 'settings.previewClipsWithSound')
      ?.run?.();

    expect(row('settings.previewClips')?.meta).toBe('settings.previewClipsWithoutSound');
    expect(mocks.chooseClips).toHaveBeenCalledWith('sound');
  });

  it.each([
    { subscribed: false, icon: 'bell-off' },
    { subscribed: true, icon: 'bell-ringing' },
  ])('show push with $icon and turn it to what it is not', ({ subscribed, icon }) => {
    mocks.subscribed = subscribed;
    renderHook(() => usePreferenceCommands());

    void row('push.title')?.run?.();

    expect(row('push.title')?.icon).toBe(icon);
    expect(mocks.setSubscribed).toHaveBeenCalledWith(!subscribed);
  });

  it('leave the age ratings out until the server has said whose they are', () => {
    mocks.ratings = undefined;

    renderHook(() => usePreferenceCommands());

    expect(labels()).not.toContain('account.ratingsCountry');
  });

  it('offer each country of the age ratings with its flag, and save a pick', () => {
    renderHook(() => usePreferenceCommands());
    const germany = listOf('account.ratingsCountry').find((value) => value.label === 'Germany');
    void germany?.run?.();

    expect(germany?.flag).toBe('DE');
    expect(mocks.choose).toHaveBeenCalledWith('DE');
  });
});
