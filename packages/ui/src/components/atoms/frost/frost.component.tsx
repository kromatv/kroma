import { Children, cloneElement, type ReactElement, type ReactNode, useContext } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useStyleScope } from '#ui/core';
import { useKitSettings } from '#ui/lib/kit-settings';
import { frostCoat } from '#ui/lib/surface/frost-coat';
import { useFrostLayer } from '#ui/lib/gl-frost/context';
import { BARE, type FrostCoat } from '#ui/lib/surface/frost-coat-types';
import { FrostGround, OnFrost } from '#ui/lib/surface/frost-ground.component';
import { useAskedStyle } from '#ui/lib/style/asked-style.hook';

/** What a registered platform blur must accept - expo-blur's <BlurView> as it
 * stands, so a shell registers the component itself, unconfigured. */
interface FrostBackdropProps {
  /** Platform blur strength, 0-100 (expo-blur's scale). */
  intensity?: number;
  /** Open string union: expo-blur's tint set is wider than the three the kit
   *  asks for, and the registered component must remain assignable. */
  tint?: 'light' | 'dark' | 'default' | (string & {});
  style?: StyleProp<ViewStyle>;
}

/** What a glass is for: a `pane` holds content and blurs what is behind it, a
 *  `bar` floats over pictures and bends them, and a `lens` stands on another
 *  glass, thin enough for that one to show through. */
type GlassKind = 'pane' | 'bar' | 'lens';

/** What a registered platform glass is handed. It draws at the corners `style`
 *  states, and clips nothing: its rim and its shadow reach past them. */
interface GlassBackdropProps {
  kind: GlassKind;
  /** The ground the glass reads as: ink on a light one is dark. */
  tint: 'light' | 'dark';
  /** The colour the glass is washed with, standing in for the surface's fill. */
  wash: string;
  style?: StyleProp<ViewStyle>;
}

interface FrostOptions {
  /** False renders the surface untouched, so a caller that is only sometimes
   *  glass states the condition rather than branching around the coat.
   *  Defaults to true. */
  on?: boolean;
  /** What a platform glass is for here, a `pane` by default. A `lens` is the one
   *  frost worn on top of another, and only a glass draws it: elsewhere the
   *  surface keeps its fill. */
  kind?: GlassKind;
  /** Blur strength in CSS px; the platform intensity is derived from it. */
  amount?: number;
  /** Defaults to the ground the app is on. Pass it only for a surface that holds
   *  one ground whatever the app chose, the way the player's chrome stays dark.
   *  For a native blur only: a browser coat has no tint of its own, and a glass
   *  reads its ground off the surface's fill. */
  tint?: 'light' | 'dark' | 'default';
}

function useShown(kind: GlassKind): boolean {
  const { glass, frostEnabled } = useKitSettings();
  const grounded = useContext(FrostGround);
  return frostEnabled && (kind === 'lens' ? glass !== null : !grounded);
}

/**
 * The frost a glass surface wears, for a control that places the layer itself.
 * `surface` is the surface's own resolved style: the native layer takes its
 * corner from that rather than being told one twice, and a platform glass its
 * fill and its edge.
 *
 * A hook, so root configuration reaches a surface that is already
 * drawn: call it at the top of the control, like any other.
 */
function useFrostCoat(surface: StyleProp<ViewStyle>, options: FrostOptions = {}): FrostCoat {
  const scope = useStyleScope();
  const source = useFrostLayer();
  const { frost, glass, frostLayerOnly: layerOnly } = useKitSettings();
  const { on = true, amount = 12, kind = 'pane', tint } = options;
  const shown = useShown(kind);
  if (!(shown && on)) {
    return BARE;
  }
  return frostCoat(surface, { kind, amount, tint, scope, frost, glass, source, layerOnly });
}

/** Whether a frost here is the platform's glass, so ink laid on it can hold its
 *  own against the picture the glass lets through. */
function useWearsGlass(): boolean {
  const { glass, frostEnabled, frostLayerOnly } = useKitSettings();
  return glass !== null && frostEnabled && !frostLayerOnly;
}

interface FrostProps extends FrostOptions {
  /** Exactly one element: the surface that wears the frost. */
  children: ReactElement;
}

/**
 * The frost a glass surface wears, as a wrapper that renders NO element of its
 * own: it puts the coat on its one child, the way `<Slot>` does (see
 * lib/slot.tsx). A frost inside it is bare: it would have only this one to blur.
 * The exception is a `lens`, the glass a bar slides over itself.
 *
 * A control whose child is a render function cannot take a layer this way:
 * those call `useFrostCoat` and place `layer` themselves.
 */
function Frost({ children, ...options }: Readonly<FrostProps>) {
  const el = Children.only(children) as ReactElement<Record<string, unknown>>;
  const { asked } = useAskedStyle(el.props);
  const coat = useFrostCoat([asked, el.props.style as StyleProp<ViewStyle>], options);
  if (options.on === false) {
    return el;
  }
  const style = [el.props.style, coat.style];
  const inner = el.props.children;
  if (typeof inner !== 'function') {
    return cloneElement(
      el,
      { style },
      coat.layer,
      <OnFrost coat={coat}>{inner as ReactNode}</OnFrost>,
    );
  }
  if (coat.layer) {
    throw new TypeError(
      '<Frost> cannot layer a render-function child; call useFrostCoat() instead',
    );
  }
  return cloneElement(el, { style });
}

export type {
  FrostBackdropProps,
  FrostCoat,
  FrostOptions,
  FrostProps,
  GlassBackdropProps,
  GlassKind,
};
export { Frost, useFrostCoat, useWearsGlass };
