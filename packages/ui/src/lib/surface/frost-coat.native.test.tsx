import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { describe, expect, it } from 'vitest';
import type { FrostBackdropProps } from '#ui/components/atoms/frost';
import { DEFAULT_STYLE_SCOPE } from '#ui/core/style-scope';
import { frostCoat } from './frost-coat';
import { BARE } from './frost-coat-types';

const Backdrop = (_props: FrostBackdropProps) => null;
const LOOK = {
  kind: 'pane',
  amount: 12,
  tint: undefined,
  scope: DEFAULT_STYLE_SCOPE,
  frost: Backdrop,
  glass: null,
  source: null,
  layerOnly: false,
} as const;

type Layer = ReactElement<{ style?: StyleProp<ViewStyle>; children?: ReactNode }>;

function coatOf(surface: ViewStyle) {
  return frostCoat(surface, LOOK);
}

function layersOf(layer: ReactNode): Layer[] {
  if (!isValidElement<Layer['props']>(layer)) {
    return [];
  }
  if (layer.type === Backdrop) {
    return [layer];
  }
  return Children.toArray(layer.props.children).filter((child) =>
    isValidElement<Layer['props']>(child),
  );
}

const flat = (layer: Layer | undefined) => StyleSheet.flatten(layer?.props.style) ?? {};

describe('a native frost on a bordered surface', () => {
  const surface = {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  };

  it('keeps the blur inside the border, on the inner corner', () => {
    const [blur] = layersOf(coatOf(surface).layer);

    expect(blur?.type).toBe(Backdrop);
    expect(flat(blur)).toMatchObject({ borderRadius: 9, overflow: 'hidden' });
  });

  it('is laid in the order it is written, which needs nothing of its surface', () => {
    const [blur] = layersOf(coatOf(surface).layer);

    expect(flat(blur).zIndex).toBeUndefined();
  });

  it('draws the border again above the blur, over the whole box', () => {
    const [, edge] = layersOf(coatOf(surface).layer);

    expect(flat(edge)).toMatchObject({
      position: 'absolute',
      top: -1,
      bottom: -1,
      borderWidth: 1,
      borderColor: 'rgba(255, 255, 255, 0.14)',
      borderRadius: 10,
      pointerEvents: 'none',
    });
  });

  it("takes the surface's own border off", () => {
    expect(StyleSheet.flatten(coatOf(surface).style)).toMatchObject({
      borderColor: 'transparent',
    });
  });
});

describe('a native frost the edge is not redrawn for', () => {
  it('leaves a borderless surface its corner and no style', () => {
    const coat = coatOf({ borderRadius: 12 });
    const layers = layersOf(coat.layer);

    expect(coat.style).toBeNull();
    expect(layers).toHaveLength(1);
    expect(flat(layers[0])).toMatchObject({ borderRadius: 12 });
  });

  it('leaves a surface shaped by a group alone', () => {
    const coat = coatOf({
      borderRadius: 10,
      borderWidth: 1,
      borderColor: 'white',
      borderTopEndRadius: 0,
      borderBottomEndRadius: 0,
    });

    expect(coat.style).toBeNull();
    expect(layersOf(coat.layer)).toHaveLength(1);
  });
});

describe('a native frost with nothing to draw it', () => {
  it('leaves the surface bare where the shell registered no blur', () => {
    expect(frostCoat({ borderRadius: 12 }, { ...LOOK, frost: null })).toBe(BARE);
  });

  it('leaves the surface bare where only a drawn layer may frost', () => {
    expect(frostCoat({ borderRadius: 12 }, { ...LOOK, layerOnly: true })).toBe(BARE);
  });
});
