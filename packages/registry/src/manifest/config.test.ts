import { describe, expect, it } from 'vitest';
import { ConfigSettings } from './config.ts';
import { Manifest } from './v3.ts';

const limit = {
  key: 'limit',
  label: 'settings.limit',
  type: 'number',
  default: '10',
  min: 1,
  max: 50,
  help: 'settings.limitHelp',
};

function refusal(settings: unknown[]): string | undefined {
  const result = ConfigSettings.safeParse(settings);
  return result.success ? undefined : result.error.issues[0]?.message;
}

describe('ConfigSettings', () => {
  it('takes a number with bounds, a select with its options and a secret', () => {
    const settings = [
      limit,
      { key: 'mode', label: 'm', type: 'select', options: ['fast', 'slow'], default: 'slow' },
      { key: 'apiKey', label: 'k', type: 'string', secret: true },
    ];

    expect(refusal(settings)).toBeUndefined();
  });

  it('takes any number where there are no bounds, and any answer of a switch', () => {
    const settings = [
      { key: 'free', label: 'f', type: 'number', default: '-1.5' },
      { key: 'low', label: 'l', type: 'number', max: 5, default: '-9' },
      { key: 'high', label: 'h', type: 'number', min: 5, default: '900' },
      { key: 'on', label: 'o', type: 'bool', default: 'true' },
      { key: 'off', label: 'o', type: 'bool', default: 'false' },
      { key: 'name', label: 'n', type: 'string', default: 'a name' },
    ];

    expect(refusal(settings)).toBeUndefined();
  });

  it.each([
    [{ key: 'Limit', label: 'l', type: 'string' }, 'a lowercase letter'],
    [{ key: 'mode', label: 'm', type: 'select' }, 'mode: a select lists its options'],
    [{ key: 'name', label: 'n', type: 'string', min: 1 }, 'name: only a number has a min or a max'],
    [{ ...limit, min: 60 }, 'limit: min is above max'],
    [{ key: 'on', label: 'o', type: 'bool', secret: true }, 'on: only a string can be secret'],
    [
      { key: 'apiKey', label: 'k', type: 'string', secret: true, default: 'x' },
      'apiKey: a secret has no default',
    ],
    [{ ...limit, default: 'ten' }, 'limit: the default does not read as its type'],
    [
      { key: 'on', label: 'o', type: 'bool', default: 'yes' },
      'on: the default does not read as its type',
    ],
    [{ ...limit, default: '51' }, 'limit: the default is outside its bounds'],
    [
      { key: 'mode', label: 'm', type: 'select', options: ['fast'], default: 'slow' },
      'mode: the default is outside',
    ],
  ])('refuses %o', (setting, message) => {
    expect(refusal([setting])).toContain(message);
  });

  it('refuses a key declared twice', () => {
    expect(refusal([limit, limit])).toBe('limit is declared twice');
  });
});

describe('Manifest config', () => {
  it('is checked when a module.json is read', () => {
    const manifest = { schemaVersion: 3, id: 'tv.kroma.x', name: 'X', version: '1.0.0' };

    const result = Manifest.safeParse({ ...manifest, config: [{ ...limit, default: '0' }] });

    expect(result.success).toBe(false);
  });
});
