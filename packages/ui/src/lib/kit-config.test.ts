import { describe, expect, it } from 'vitest';
import type { DeviceStore } from '#ui/lib/device/device-store';
import { createFrostHost } from '#ui/lib/gl-frost/host';
import { createMenuKeys } from '#ui/lib/keys/menu-keys';
import { createScrollLock } from '#ui/lib/overlay/scroll-lock';
import { type FormFactor, settingsOf } from './kit-config';
import type { KitSettings } from './kit-settings';

const owned = {
  menuKeys: createMenuKeys(),
  scrollLock: createScrollLock(),
  frostHost: createFrostHost(),
};

const copyText = () => Promise.resolve(true);

const outer: KitSettings = {
  deviceStore: undefined,
  menuKeys: null,
  scrollLock: null,
  entry: { physicalKeyboard: false, size: 'md' },
  surfaces: 'panel',
  frostEnabled: true,
  frostLayerOnly: false,
  veilBitmap: true,
  image: null,
  frost: null,
  glass: null,
  frostHost: null,
  heldMenu: null,
  sheet: null,
};

describe('settingsOf', () => {
  it('keeps everything of the root around it when nothing is stated', () => {
    const { frost, ...rest } = outer;

    expect(settingsOf({}, outer, owned)).toEqual({ ...rest, ...owned });
    expect(frost).toBeNull();
  });

  it('paints a television with frost layers and veil bitmaps, a browser with neither', () => {
    const tv = settingsOf({ formFactor: 'tv' }, { ...outer, veilBitmap: false }, owned);
    const browser = settingsOf({ formFactor: 'browser' }, outer, owned);

    expect(tv).toMatchObject({ surfaces: 'auto', frostLayerOnly: true, veilBitmap: true });
    expect(browser).toMatchObject({ surfaces: 'auto', frostLayerOnly: false, veilBitmap: false });
  });

  it('expects a physical keyboard everywhere but on a television', () => {
    const factors: FormFactor[] = ['tv', 'phone', 'browser'];

    const typing = factors.map(
      (formFactor) => settingsOf({ formFactor }, outer, owned).entry.physicalKeyboard,
    );

    expect(typing).toEqual([false, true, true]);
  });

  it('copies the way the root says, and the roots inside it do too', () => {
    const root = settingsOf({ copyText }, outer, owned);
    const inner = settingsOf({}, { ...outer, ...root }, owned);

    expect(root.copyText).toBe(copyText);
    expect(inner.copyText).toBe(copyText);
  });

  it('gives a phone its sheets as dialogs, with no veil bitmap', () => {
    const phone = settingsOf({ formFactor: 'phone' }, outer, owned);

    expect(phone).toMatchObject({ surfaces: 'dialog', veilBitmap: false });
  });

  it('lets a stated value win over the form factor, false included', () => {
    const settings = settingsOf(
      {
        formFactor: 'tv',
        surfaces: 'dialog',
        frostLayerOnly: false,
        veilBitmap: false,
        frostEnabled: false,
        entry: { physicalKeyboard: true },
      },
      outer,
      owned,
    );

    expect(settings).toMatchObject({
      surfaces: 'dialog',
      frostLayerOnly: false,
      veilBitmap: false,
      frostEnabled: false,
      entry: { physicalKeyboard: true, size: 'tv' },
    });
  });

  it('shares the services of the root around it rather than starting its own', () => {
    const inner = settingsOf(
      {},
      { ...outer, ...owned },
      { menuKeys: createMenuKeys(), scrollLock: createScrollLock(), frostHost: createFrostHost() },
    );

    expect(inner.menuKeys).toBe(owned.menuKeys);
    expect(inner.scrollLock).toBe(owned.scrollLock);
    expect(inner.frostHost).toBe(owned.frostHost);
  });

  it('takes a device store stated as null, which says the device has none', () => {
    const store: DeviceStore = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    };
    const kept = settingsOf({}, { ...outer, deviceStore: store }, owned);
    const dropped = settingsOf({ deviceStore: null }, { ...outer, deviceStore: store }, owned);

    expect(kept.deviceStore).toBe(store);
    expect(dropped.deviceStore).toBeNull();
  });
});
