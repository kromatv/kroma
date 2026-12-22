// @vitest-environment jsdom
import { SettingsView } from '@kromatv/client/admin';
import { screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { PrivacyStep } from './privacy-step.component';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';
import { press, showStep } from './setup-screen.fixture';

const SWITCH = 'Send anonymous statistics';

const admin = { settings: vi.fn(), updateSettings: vi.fn() };
const moves = { onBack: vi.fn(), onContinue: vi.fn() };

function held({ counted }: { counted: boolean }) {
  const row = {
    key: 'anonStats',
    label: 'Statistics',
    kind: 'toggle',
    value: counted,
    applied: true,
  };
  return SettingsView.parse({ view: 'general', groups: [{ title: 'Privacy', rows: [row] }] });
}

const show = () => showStep(<PrivacyStep {...moves} />, { server: { admin } });

beforeEach(() => {
  vi.resetAllMocks();
  admin.settings.mockResolvedValue(held({ counted: true }));
  admin.updateSettings.mockResolvedValue(undefined);
});

it.each([true, false])('holds the switch as the server does (%s)', async (counted) => {
  admin.settings.mockResolvedValue(held({ counted }));

  await show();

  expect(screen.getByRole('heading', { name: 'Anonymous statistics' })).toBeTruthy();
  expect(screen.getByText(/^Once a day, your server sends an anonymous report/)).toBeTruthy();
  expect(screen.getByRole('switch', { name: SWITCH }).getAttribute('aria-checked')).toBe(
    String(counted),
  );
});

it('shows no switch before the server has answered', async () => {
  admin.settings.mockReturnValue(pendingAnswer().promise);

  await show();

  expect(screen.queryByRole('switch')).toBeNull();
  expect(screen.queryByText(/could not read this setting/)).toBeNull();
});

it('says the setting could not be read, and still lets the owner finish', async () => {
  admin.settings.mockRejectedValue(new Error('offline'));
  await show();

  await press('Finish');

  expect(
    screen.getByText('KROMA could not read this setting. Reload the page, then try again.'),
  ).toBeTruthy();
  expect(screen.queryByRole('switch')).toBeNull();
  expect(admin.updateSettings).not.toHaveBeenCalled();
  expect(moves.onContinue).toHaveBeenCalledTimes(1);
});

it('keeps what the owner chose, then moves on', async () => {
  const kept = pendingAnswer();
  admin.updateSettings.mockReturnValue(kept.promise);
  await show();
  await press(SWITCH, 'switch');

  await press('Finish');

  expect(admin.updateSettings).toHaveBeenCalledExactlyOnceWith({ anonStats: false });
  expect(screen.getByRole('button', { name: 'Finish' }).getAttribute('aria-busy')).toBe('true');
  expect(moves.onContinue).not.toHaveBeenCalled();

  kept.answer(undefined);

  await vi.waitFor(() => expect(moves.onContinue).toHaveBeenCalledTimes(1));
});

it('goes back without keeping anything', async () => {
  await show();

  await press('Back');

  expect(moves.onBack).toHaveBeenCalledTimes(1);
  expect(admin.updateSettings).not.toHaveBeenCalled();
});
