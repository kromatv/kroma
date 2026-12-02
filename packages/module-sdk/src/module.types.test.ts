import type { CORE_SLOTS, CoreSlot } from '@kromatv/registry';
import type { ComponentType } from 'react';
import { describe, expectTypeOf, it } from 'vitest';
import type { SlotName, SlotProps, SlotsFilling } from './module';

type PanelSlot = {
  [Name in CoreSlot]: (typeof CORE_SLOTS)[Name] extends 'panel' ? Name : never;
}[CoreSlot];

const Panel = () => null;

describe('the slots a core page opens', () => {
  it('are the panel slots the manifest contract lists', () => {
    expectTypeOf<SlotName>().toEqualTypeOf<PanelSlot>();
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
