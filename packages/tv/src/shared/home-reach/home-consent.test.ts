import { ModuleId } from '@kromatv/client/modules';
import { describe, expect, it, vi } from 'vitest';
import { createHomeConsent, type HomeQuestion } from '#tv/shared/home-reach/home-consent';

const KEY = 'kroma:home-reach';

function memoryStore(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
    removeItem: (key: string) => {
      items.delete(key);
    },
  };
}

function question(module = 'tv.kroma.lights'): HomeQuestion {
  return { module: ModuleId.parse(module), name: 'Lumières', host: '192.168.1.20' };
}

describe('the consent of the person in front of the television', () => {
  it('asks once and lets every request of the module through once allowed', async () => {
    const storage = memoryStore();
    const consent = createHomeConsent(storage);

    const first = consent.ask(question());
    const second = consent.ask(question());
    const asked = consent.current();
    consent.allow();

    expect(asked).toEqual(question());
    expect(await first).toBe(true);
    expect(await second).toBe(true);
    expect(consent.current()).toBeNull();
    expect(storage.items.get(KEY)).toBe('["tv.kroma.lights"]');
    expect(await createHomeConsent(storage).ask(question())).toBe(true);
  });

  it('refuses the module until the app starts again once declined', async () => {
    const storage = memoryStore();
    const consent = createHomeConsent(storage);

    const asked = consent.ask(question());
    consent.decline();
    const restarted = createHomeConsent(storage);
    void restarted.ask(question());

    expect(await asked).toBe(false);
    expect(await consent.ask(question())).toBe(false);
    expect(storage.items.has(KEY)).toBe(false);
    expect(restarted.current()).toEqual(question());
  });

  it('puts one question at a time on screen and tells who listens of each change', async () => {
    const consent = createHomeConsent(memoryStore());
    const heard = vi.fn();
    const stop = consent.subscribe(heard);

    const lights = consent.ask(question());
    const roku = consent.ask(question('tv.kroma.roku'));
    consent.allow();
    const next = consent.current();
    consent.decline();
    stop();
    consent.allow();
    consent.decline();

    expect(await lights).toBe(true);
    expect(await roku).toBe(false);
    expect(next?.module).toBe('tv.kroma.roku');
    expect(heard).toHaveBeenCalledTimes(4);
  });

  it('starts from nothing when what was kept is not a list of modules', async () => {
    const consent = createHomeConsent(memoryStore({ [KEY]: '{"all":true}' }));

    void consent.ask(question());

    expect(consent.current()).toEqual(question());
  });

  it('starts from nothing when what was kept is not JSON', () => {
    const consent = createHomeConsent(memoryStore({ [KEY]: 'yes' }));

    void consent.ask(question());

    expect(consent.current()).toEqual(question());
  });
});
