import { I18nProvider } from '@kromatv/ui';
import { configureKit, KitProvider } from '@kromatv/ui/kit';
import { act, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const television = {
  canChange: true,
  canShowLate: true,
  read: () => Promise.resolve(null),
  show: () => Promise.resolve(),
};

vi.mock('expo', () => ({ requireOptionalNativeModule: () => television }));

const { AppIconPicker } = await import('./index');
const { WIDE_PICTURES } = await import('./wide-pictures');

const KIT = configureKit({ formFactor: 'tv', remote: true });

it('says what to do on a television whose Home Screen keeps the icon from before', async () => {
  render(
    <KitProvider config={KIT}>
      <I18nProvider locale="en">
        <AppIconPicker pictures={WIDE_PICTURES} aspect={5 / 3} />
      </I18nProvider>
    </KitProvider>,
  );
  await act(() => Promise.resolve());

  expect(
    screen.getByText('If the Home Screen still shows the old icon, restart the TV.'),
  ).toBeTruthy();
});
