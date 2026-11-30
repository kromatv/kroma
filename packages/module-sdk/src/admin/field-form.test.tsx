// @vitest-environment jsdom

import type { EngineField } from '@kromatv/client/modules';
import { I18nProvider } from '@kromatv/ui';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FieldForm } from './field-form.component';

const { clearPressGuard, render } = createInputTestHost();

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function drawn(fields: EngineField[], values: Record<string, string>) {
  const onChange = vi.fn();
  render(
    <KitProvider config={{ entry: { physicalKeyboard: true } }}>
      <I18nProvider locale="en">
        <FieldForm fields={fields} values={values} onChange={onChange} />
      </I18nProvider>
    </KitProvider>,
  );
  clearPressGuard();
  return onChange;
}

describe('FieldForm', () => {
  it('draws a bool as a switch and reports the flip as text', () => {
    const onChange = drawn([{ key: 'loud', label: 'Loud', type: 'bool' }], { loud: 'false' });

    fireEvent.click(screen.getByRole('switch'));

    expect(onChange).toHaveBeenCalledWith('loud', 'true');
  });

  it('draws a number with steppers and reports the new number as text', () => {
    const limit: EngineField = { key: 'limit', label: 'Limit', type: 'number', min: 1, max: 50 };
    const onChange = drawn([limit], { limit: '10' });

    fireEvent.click(screen.getByLabelText('Increase'));

    expect(onChange).toHaveBeenCalledWith('limit', '11');
  });

  it('does not step a number past its bound', () => {
    const limit: EngineField = { key: 'limit', label: 'Limit', type: 'number', max: 50 };
    const onChange = drawn([limit], { limit: '50' });

    fireEvent.click(screen.getByLabelText('Increase'));

    expect(onChange).not.toHaveBeenCalled();
  });

  it('puts the help line under the field it explains', () => {
    drawn([{ key: 'name', label: 'Name', type: 'string', help: 'Shown on every note' }], {});

    expect(screen.getByText('Shown on every note')).toBeTruthy();
  });

  it('masks a secret and reports what was typed', () => {
    const onChange = drawn([{ key: 'apiKey', label: 'API key', type: 'string', secret: true }], {});

    fireEvent.change(screen.getByLabelText('API key'), { target: { value: 'k-123' } });

    expect(screen.getByLabelText('API key').getAttribute('type')).toBe('password');
    expect(onChange).toHaveBeenCalledWith('apiKey', 'k-123');
  });
});
