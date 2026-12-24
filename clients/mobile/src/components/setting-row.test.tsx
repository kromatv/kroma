// @vitest-environment jsdom

import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { openScreen } from '#mobile/screens/signed-in-phone.fixture';
import { SettingRow } from './setting-row.component';

const glyphs = () => screen.getByRole('button').querySelectorAll('svg').length;

describe('a row of settings', () => {
  it('says its value with its label', () => {
    const onPress = vi.fn();
    openScreen(<SettingRow icon="gauge" label="Speed" value="Normal" onPress={onPress} />);

    fireEvent.click(screen.getByRole('button', { name: 'Speed: Normal' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['page', 2],
    ['sheet', 2],
    ['action', 1],
  ] as const)('ends as the %s it opens', (ends, count) => {
    openScreen(<SettingRow icon="gauge" label="Speed" ends={ends} onPress={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Speed' })).toBeTruthy();
    expect(glyphs()).toBe(count);
  });
});
