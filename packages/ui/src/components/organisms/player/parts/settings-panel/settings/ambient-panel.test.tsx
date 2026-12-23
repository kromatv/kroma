// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '#ui/services/i18n';
import { AmbientPanel } from './ambient-panel.component';

afterEach(cleanup);

describe('AmbientPanel', () => {
  it('offers off and the four speeds, and says what the light does', () => {
    render(
      <I18nProvider locale="en">
        <AmbientPanel current="moderate" onSelect={vi.fn()} onBack={vi.fn()} />
      </I18nProvider>,
    );

    for (const label of ['Off', 'Subtle', 'Moderate', 'High', 'Intense']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByText(/the way lights behind a television do/)).toBeTruthy();
  });

  it('chooses a speed and steps back to the menu', () => {
    const onSelect = vi.fn();
    const onBack = vi.fn();
    render(
      <I18nProvider locale="en">
        <AmbientPanel current="moderate" onSelect={onSelect} onBack={onBack} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByText('Intense'));

    expect(onSelect).toHaveBeenCalledWith('intense');
    expect(onBack).toHaveBeenCalled();
  });
});
