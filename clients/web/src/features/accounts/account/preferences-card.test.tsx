import { type User, UserId } from '@kromatv/client/accounts';
import { FlagsProvider } from '@kromatv/core/react';
import type { Locale } from '@kromatv/i18n';
import { I18nProvider, PreviewClipsProvider } from '@kromatv/ui';
import { cleanup, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { person, press } from '#web/shared/lib/providers/page-stage.fixture';
import { BlurPreferenceProvider, getBlurPref } from '#web/shared/lib/settings/blur-pref';
import { showPage } from '../accounts-stage.fixture';
import { PreferencesCard } from './preferences-card.component';

const AUDIO = 'Preferred audio language';
const SUBTITLES = 'Preferred subtitle language';
const TIME = 'Time format';

const update = vi.fn();
const updateUser = vi.fn();
const onLocaleChange = vi.fn<(locale: Locale) => void>();

function show(
  user: Partial<User> | null = {},
  around: (card: ReactElement) => ReactElement = (card) => card,
) {
  const page = around(
    <I18nProvider locale="en" onLocaleChange={onLocaleChange}>
      <BlurPreferenceProvider>
        <PreferencesCard />
      </BlurPreferenceProvider>
    </I18nProvider>,
  );
  return showPage(page, {
    client: { accounts: { update, ratings: { get: () => new Promise(() => undefined) } } },
    auth: { user: user && { ...person('ana'), ...user }, updateUser },
  });
}

const chosen = (label: string) =>
  screen.getByRole('combobox', { name: new RegExp(label) }).getAttribute('aria-label');

const open = (label: string) => press(new RegExp(label), 'combobox');

async function choose(label: string, option: string) {
  await open(label);
  await press(option, 'option');
}

beforeEach(() => {
  update.mockImplementation(async (patch: Partial<User>) => ({ user: patch }));
});

afterEach(() => {
  vi.resetAllMocks();
});

describe('the clock an account reads', () => {
  it('is automatic until one is chosen, and saved the moment it is', async () => {
    await show({ timeFormat: null });
    const before = chosen(TIME);

    await choose(TIME, '24-hour (20:15)');

    expect(before).toBe(`${TIME}: Automatic`);
    expect(update).toHaveBeenCalledExactlyOnceWith({ timeFormat: '24h' });
    expect(updateUser).toHaveBeenCalledExactlyOnceWith({ timeFormat: '24h' });
  });

  it('goes back to the one before when the server refuses, and says so', async () => {
    update.mockRejectedValue(new Error('refused'));
    await show({ timeFormat: '12h' });

    await choose(TIME, 'Automatic');

    expect(updateUser).toHaveBeenLastCalledWith({ timeFormat: '12h' });
    expect(screen.getByText("Couldn't save")).toBeTruthy();
  });
});

describe('the playback languages of an account', () => {
  it('shows what the account holds, however the server spells it', async () => {
    await show({ audioLanguage: 'fr-ca', subtitleLanguage: 'off' });

    expect(chosen(AUDIO)).toBe(`${AUDIO}: French (Canada)`);
    expect(chosen(SUBTITLES)).toBe(`${SUBTITLES}: Off`);
  });

  it('shows no preference where the account has none', async () => {
    await show(null);

    expect(chosen(AUDIO)).toBe(`${AUDIO}: No preference`);
    expect(chosen(SUBTITLES)).toBe(`${SUBTITLES}: No preference`);
  });

  it('saves a language the moment it is chosen', async () => {
    await show();

    await choose(AUDIO, 'Japanese');

    expect(update).toHaveBeenCalledExactlyOnceWith({ audioLanguage: 'ja' });
    expect(updateUser).toHaveBeenCalledWith({ audioLanguage: 'ja' });
    expect(chosen(AUDIO)).toBe(`${AUDIO}: Japanese`);
    expect(chosen(SUBTITLES)).toBe(`${SUBTITLES}: No preference`);
  });

  it('turns subtitles off, which the sound cannot be', async () => {
    await show();
    await open(AUDIO);
    const offered = screen.queryByRole('option', { name: 'Off' });
    await press('No preference', 'option');

    await choose(SUBTITLES, 'Off');

    expect(offered).toBeNull();
    expect(update).toHaveBeenLastCalledWith({ subtitleLanguage: 'off' });
    expect(chosen(SUBTITLES)).toBe(`${SUBTITLES}: Off`);
  });

  it('goes back to what it was, and says why, when the server refuses', async () => {
    update.mockRejectedValue(new Error('offline'));
    await show({ subtitleLanguage: 'fr' });

    await choose(SUBTITLES, 'Japanese');

    expect(chosen(SUBTITLES)).toBe(`${SUBTITLES}: French`);
    expect(screen.getByText("Couldn't save")).toBeTruthy();
  });
});

describe('the look and the language of the interface', () => {
  it('turns the blur off on this device', async () => {
    await show();

    await press('Background blur', 'switch');

    expect(getBlurPref()).toBe(false);
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false');
  });

  it('says how the preview clips play, for an account that has them', async () => {
    const user = { id: UserId.parse('ana'), audioLanguage: null };
    await show();
    expect(screen.queryByRole('combobox', { name: /Preview clips/ })).toBeNull();
    cleanup();

    await show({}, (card) => (
      <FlagsProvider value={{ previewClips: true }}>
        <PreviewClipsProvider user={user} av1={false} first="silent">
          {card}
        </PreviewClipsProvider>
      </FlagsProvider>
    ));
    await choose('Preview clips', 'With sound');

    expect(chosen('Preview clips')).toBe('Preview clips: With sound');
  });

  it('speaks the language picked', async () => {
    await show();

    await press(/^Interface language/);
    await press('Deutsch, German', 'radio');

    expect(onLocaleChange).toHaveBeenCalledWith('de');
  });
});
