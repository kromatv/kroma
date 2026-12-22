// @vitest-environment jsdom
import type { Locale } from '@kromatv/i18n';
import { I18nProvider } from '@kromatv/ui';
import { fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { LanguageStep } from './language-step.component';
import { press, showStep } from './setup-screen.fixture';

const onContinue = vi.fn();

function Speaking() {
  const [locale, setLocale] = useState<Locale>('en');
  return (
    <I18nProvider locale={locale} onLocaleChange={setLocale}>
      <LanguageStep onContinue={onContinue} />
    </I18nProvider>
  );
}

beforeEach(() => {
  onContinue.mockReset();
});

it('opens on the language in use', async () => {
  await showStep(<Speaking />);

  expect(screen.getByRole('heading', { name: 'Hello.' })).toBeTruthy();
  expect(screen.getByText('Choose the language KROMA speaks to you.')).toBeTruthy();
  expect(screen.getByRole('radio', { name: /^English/ }).getAttribute('aria-checked')).toBe('true');
});

it('speaks another language as soon as it is chosen, and stays on the step', async () => {
  await showStep(<Speaking />);

  await press(/^Français/, 'radio');

  expect(screen.getByRole('radio', { name: /^Français/ }).getAttribute('aria-checked')).toBe(
    'true',
  );
  expect(screen.queryByRole('heading', { name: 'Hello.' })).toBeNull();
  expect(onContinue).not.toHaveBeenCalled();
});

it('finds a language by its name, and says when there is none', async () => {
  await showStep(<Speaking />);

  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'fran' } });

  expect(screen.getAllByRole('radio')).toHaveLength(1);

  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzz' } });

  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.getByText(/^No language matches/)).toBeTruthy();
});

it('goes on, with no step to go back to', async () => {
  await showStep(<Speaking />);

  await press('Continue');

  expect(onContinue).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
});
