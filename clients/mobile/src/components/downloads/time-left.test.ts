import type { MessageKey } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { timeLeft } from './time-left';

const t = (key: MessageKey, vars: Record<string, string | number> = {}) =>
  `${key.replace('format.duration', '')} ${Object.values(vars).join(':')}`;

describe('the time a download still takes', () => {
  it.each([
    [0, 'Seconds 5'],
    [5, 'Seconds 5'],
    [12, 'Seconds 15'],
    [55, 'Seconds 55'],
    [56, 'Minutes 1'],
    [60, 'Minutes 1'],
    [61, 'Minutes 2'],
    [3601, 'Hours 1:01'],
  ])('%d seconds read %s', (seconds, text) => {
    expect(timeLeft(t, seconds)).toBe(text);
  });
});
