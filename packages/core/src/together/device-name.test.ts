import { afterEach, describe, expect, it, vi } from 'vitest';
import { deviceNamed, newName } from './device-name';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('newName', () => {
  it('draws 16 hex digits, new every time', () => {
    const names = [newName(), newName()];

    expect(names[0]).toMatch(/^[0-9a-f]{16}$/);
    expect(names[1]).not.toBe(names[0]);
  });

  it.each([
    ['no crypto', undefined],
    ['a crypto that draws nothing', {}],
  ])('names a device with %s, as React Native, by the moment it was asked', (_name, crypto) => {
    vi.stubGlobal('crypto', crypto);
    vi.spyOn(Date, 'now').mockReturnValue(1_766_400_000_000);
    vi.spyOn(performance, 'now').mockReturnValue(1234.567);

    const name = deviceNamed('t', newName());

    expect(name).toBe('tmjh0yayo-qglj');
  });
});

describe('deviceNamed', () => {
  it('says which part the device has in the room', () => {
    expect([deviceNamed('t', 'a1'), deviceNamed('l', 'a1')]).toEqual(['ta1', 'la1']);
  });
});
