// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import type { Insets, LayoutChangeEvent } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { layout } from '#ui/testing';

const rn = vi.hoisted(() => ({ isTV: false }));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    useTVEventHandler: undefined,
    Platform: {
      ...actual.Platform,
      OS: 'ios',
      get isTV() {
        return rn.isTV;
      },
    },
  };
});

afterEach(cleanup);

const PHONE = { isTV: false };
const TELEVISION = { isTV: true };

async function probe(
  device: { isTV: boolean },
  asked?: number | Insets,
  onLayout?: (event: LayoutChangeEvent) => void,
) {
  rn.isTV = device.isTV;
  vi.resetModules();
  const { useFingerTarget } = await import('./use-finger-target.hook');
  const { Text, View } = await import('react-native');
  function Probe() {
    const target = useFingerTarget(asked, onLayout);
    return (
      <View accessibilityLabel="control" onLayout={target.onLayout}>
        <Text>{JSON.stringify(target.hitSlop ?? null)}</Text>
      </View>
    );
  }
  render(<Probe />);
  return screen.getByLabelText('control');
}

const reach = (node: HTMLElement) => JSON.parse(node.textContent ?? 'null');

describe('a control a finger presses', () => {
  it('reaches 44 points around a small round button', async () => {
    const control = await probe(PHONE);

    layout(control, { width: 32, height: 32 });

    expect(reach(control)).toEqual({ top: 6, bottom: 6, left: 6, right: 6 });
  });

  it('reaches up and down only from a wide, short pill', async () => {
    const control = await probe(PHONE);

    layout(control, { width: 120, height: 33 });

    expect(reach(control)).toEqual({ top: 6, bottom: 6, left: 0, right: 0 });
  });

  it('adds nothing to a control already 44 points both ways', async () => {
    const control = await probe(PHONE);

    layout(control, { width: 160, height: 50 });

    expect(reach(control)).toBeNull();
  });

  it('keeps the slop a caller states itself', async () => {
    const control = await probe(PHONE, 8);

    expect(reach(control)).toBe(8);
  });

  it('still runs the caller’s own onLayout', async () => {
    const onLayout = vi.fn();
    const control = await probe(PHONE, undefined, onLayout);

    layout(control, { width: 32, height: 32 });

    expect(onLayout).toHaveBeenCalledOnce();
  });
});

describe('a control a remote reaches', () => {
  it('grows nothing, having no finger to miss it', async () => {
    const control = await probe(TELEVISION, undefined, () => {});

    layout(control, { width: 32, height: 32 });

    expect(reach(control)).toBeNull();
  });
});
