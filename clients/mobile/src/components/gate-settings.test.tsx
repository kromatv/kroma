import { createInputTestHost } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { GateSettings } from './gate-settings.component';

const choose = vi.hoisted(() => vi.fn());
vi.mock('#mobile/lib/i18n', () => ({
  osLanguageTags: () => ['fr-CH'],
  useI18n: () => ({ locale: 'en', choose }),
  useT: () => (key: string) => key,
}));

const host = createInputTestHost();

it('lists the languages once asked, and closes on the one picked', () => {
  host.render(<GateSettings />);
  expect(screen.queryByText('Français')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'nav.settings' }));
  fireEvent.click(screen.getByRole('radio', { name: /^Français/ }));

  expect(choose).toHaveBeenCalledWith('fr', expect.anything());
  expect(screen.queryByText('Français')).toBeNull();
});
