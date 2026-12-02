import type { CORE_SLOTS, CoreSlot } from '@kromatv/registry';
import type { ComponentProps, ComponentType } from 'react';
import { describe, expectTypeOf, it } from 'vitest';
import type { SlotName, SlotProps, SlotsFilling } from './module';
import type { ModuleSlot } from './slot';

declare module './module' {
  interface SlotProps {
    'tv.kroma.test/client.settings': { clientId: string; readOnly: boolean };
  }
}

type PanelSlot = {
  [Name in CoreSlot]: (typeof CORE_SLOTS)[Name] extends 'panel' ? Name : never;
}[CoreSlot];

type ClientSettings = 'tv.kroma.test/client.settings';

const Panel = () => null;

describe('the slots a core page opens', () => {
  it('are the panel slots the manifest contract lists, by their bare names', () => {
    expectTypeOf<Exclude<SlotName, `${string}/${string}`>>().toEqualTypeOf<PanelSlot>();
  });
});

describe('a slot a module opens, once slots.d.ts adds its props', () => {
  it('is a slot name the page that opens it draws, its props typed', () => {
    type Drawn = ComponentProps<typeof ModuleSlot<ClientSettings>>;

    expectTypeOf<Drawn['clientId']>().toEqualTypeOf<string>();
    expectTypeOf<Drawn['readOnly']>().toEqualTypeOf<boolean>();
  });

  it('takes a component typed by those props from the module that fills it', () => {
    expectTypeOf<SlotsFilling<ClientSettings | 'requests.detail'>>().toEqualTypeOf<{
      'tv.kroma.test/client.settings': ComponentType<{ clientId: string; readOnly: boolean }>;
      'requests.detail': ComponentType<SlotProps['requests.detail']>;
    }>();
  });
});

describe('the slots a module fills once its ui is declared', () => {
  it('take a component for each slot ui lists, typed by that slot', () => {
    expectTypeOf<SlotsFilling<'requests.detail'>>().toEqualTypeOf<{
      'requests.detail': ComponentType<SlotProps['requests.detail']>;
    }>();
  });

  it('refuse a slot ui does not list, and miss none it lists', () => {
    const extra: SlotsFilling<'requests.detail'> = {
      'requests.detail': Panel,
      // @ts-expect-error monitoring.detail is not in ui
      'monitoring.detail': Panel,
    };
    // @ts-expect-error requests.detail is in ui and has no component
    const missing: SlotsFilling<'requests.detail'> = {};

    expectTypeOf(extra).toBeObject();
    expectTypeOf(missing).toBeObject();
  });

  it('leave out a name ui lists that is no slot of the core', () => {
    expectTypeOf<SlotsFilling<'title.panel' | 'library.upgrades'>>().toEqualTypeOf<{
      'library.upgrades': ComponentType<SlotProps['library.upgrades']>;
    }>();
  });
});
