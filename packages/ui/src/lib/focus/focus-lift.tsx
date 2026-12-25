// Keeping the focused control on top, all the way up.
//
// `z-index` only orders siblings inside one stacking context, and
// react-native-web gives every view an explicit `z-index: 0`. So lifting the
// focused control lifts it within its own row and no further: the NEXT row is a
// separate container at the same level, and it paints over the focus ring and
// the focus scale of the row above regardless.
//
// A control therefore cannot solve this alone - every container between it and
// the screen has to rise with it. That is what this does: a control reports
// focus to the nearest <FocusLift>, which lifts itself AND reports up to the
// next one, so the whole chain from the tile to the screen rises together and
// falls back the moment focus leaves.
//
// It is wired into <Focusable> and the kit's focus containers, so components
// inherit it rather than each remembering to stack themselves.

import { createContext, type ReactNode, type Ref, useContext, useEffect, useState } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import { style } from '#ui/core';
import { WEB } from '../platform';

type Report = (focused: boolean) => void;

const LiftContext = createContext<Report | null>(null);

/** Report focus to the enclosing <FocusLift>; <Focusable> calls this. */
export function useFocusLift(): Report | null {
  return useContext(LiftContext);
}

/** One layer clear of a sibling, the same step <Focusable> and <ButtonGroup>
 *  use, so a control sitting in several of these cannot fight itself. */
export const LIFTED: ViewStyle = style({ z: 1 });

/** The resting half of <LIFTED>, and never `null`: on Fabric a `zIndex` that
 *  appears and disappears flattens and unflattens the native view under it, and
 *  the mount operations aimed at the tag it just dropped are discarded
 *  ("Unable to find viewState for tag"), which loses the row's layout. */
export const GROUNDED: ViewStyle = style({ z: 0 });

/** What a control's face is lifted with. In a browser the face is the control's
 *  one element; elsewhere the box around it rises in its place. */
export const faceLift = ({ focused }: Readonly<{ focused: boolean }>) =>
  WEB && focused ? LIFTED : GROUNDED;

// The parent hears an edge from the event that made it, so the whole chain is
// drawn once: told from an effect, each container would rise a draw later than
// the one inside it. Never from a `setState` updater, which React runs while it
// draws, and twice under StrictMode.
function createLift(show: Report) {
  let held = 0;
  let parent: Report | null = null;
  const report: Report = (focused) => {
    const was = held > 0;
    held = Math.max(0, held + (focused ? 1 : -1));
    const lifted = held > 0;
    if (lifted !== was) {
      show(lifted);
      parent?.(lifted);
    }
  };
  return {
    report,
    join: (around: Report | null) => {
      parent = around;
      if (held > 0) {
        parent?.(true);
      }
      return () => {
        if (held > 0) {
          parent?.(false);
        }
        parent = null;
      };
    },
  };
}

/**
 * Makes its subtree's focus visible to a container, so the container can lift
 * ITSELF above its siblings while it holds the focus.
 *
 * Renders no element of its own, and that is the point: putting a wrapper view
 * inside a flex row turns N children into one and collapses the row.
 *
 * ```tsx
 * <FocusLiftHost>
 *   {(held) => <View style={[worn, held ? LIFTED : GROUNDED]}>{children}</View>}
 * </FocusLiftHost>
 * ```
 */
export function FocusLiftHost({ children }: Readonly<{ children: (held: boolean) => ReactNode }>) {
  const [lifted, setLifted] = useState(false);
  const [lift] = useState(() => createLift(setLifted));
  const parent = useFocusLift();
  useEffect(() => lift.join(parent), [lift, parent]);

  return <LiftContext value={lift.report}>{children(lifted)}</LiftContext>;
}

/**
 * A view that rises above its siblings while anything inside it holds the
 * focus, and reports the same edge to the container around it.
 */
export function FocusLiftView({
  style: worn,
  ref,
  children,
}: Readonly<{ style?: StyleProp<ViewStyle>; ref?: Ref<View>; children: ReactNode }>) {
  return (
    <FocusLiftHost>
      {(held) => (
        <View ref={ref} style={[worn, held ? LIFTED : GROUNDED]}>
          {children}
        </View>
      )}
    </FocusLiftHost>
  );
}
