import type { Direction } from '@kromatv/spatial-nav';
import type { ComponentRef, ReactElement, ReactNode, Ref } from 'react';
import type {
  AccessibilityRole,
  Insets,
  LayoutChangeEvent,
  StyleProp,
  View,
  ViewStyle,
} from 'react-native';
import type { AnySv, StyleDecl, SvStateName } from '#ui/core';
import type { RingToken } from '#ui/core/theme';
import type { HoverEvent } from '#ui/lib/pointer/use-hover.hook';
import type { A11yProps, AdjustableValue } from '#ui/lib/a11y/a11y';
import type { KeyProps } from '#ui/lib/keys/key-press.hook';
import type { RingPlacement } from '#ui/lib/focus-ring/ring-scope';

// `option`, `gridcell`, `menuitemcheckbox` and `menuitemradio` are not in React
// Native's union: react-native-web passes them through to the ARIA role a
// listbox row, a grid's cell or a menu's choice needs, but Android's
// accessibility delegate THROWS on them, so the native forms swap them for the
// nearest legal role and keep the selected state (see `platformRole`).
type FocusRole = AccessibilityRole | 'option' | 'gridcell' | 'menuitemcheckbox' | 'menuitemradio';

/** What the control claims about itself, in whichever shape the platform reads
 *  (`#ui/lib/a11y`). */
type A11yState = A11yProps | undefined;

/** Moves the spatial navigator's focus onto one control, from code. */
interface FocusHandle {
  focus: () => void;
}

/** What `aria-current` a control claims; see `current` on FocusableProps. */
type FocusCurrent = 'page' | 'step';

/** The element a control renders in place of its own, named by `asChild`. */
type HostElement = ReactElement<{ children?: ReactNode }>;

/**
 * What a child render function is handed. `slots` is the recipe resolved
 * against the live interaction state, so a child spends finished values rather
 * than re-deriving them from `focused` / `pressed` / `hovered`.
 */
interface FocusState<R extends AnySv = AnySv> {
  focused: boolean;
  pressed: boolean;
  hovered: boolean;
  /** The recipe resolved against the live state. Empty when no `sv` was given. */
  slots: ReturnType<R>;
}

interface FocusableProps<R extends AnySv = AnySv> {
  /**
   * Render onto the one element the children resolve to instead of onto a
   * pressable of the caller's own: a router's link, so the control is a real
   * `<a href>` whose click the router owns. That element's own children are the
   * control's content.
   *
   * Ignored where there is no document, and by a control the spatial navigator
   * drives. Both fall back to the pressable, whose activation is `onPress`, so a
   * control that has to work on either passes both.
   */
  asChild?: boolean;
  /**
   * The component's recipe. <Focusable> owns the interaction state, so it is the
   * only place that can resolve one: it paints the `root` slot on itself and
   * hands the rest to `children`.
   */
  sv?: R;
  /** The variant picks to resolve `sv` with, typed to the recipe's own groups. */
  vars?: Parameters<R>[0];
  onPress?: () => void;
  /** A finger or OK held down; given, OK acts on its release, not its press. */
  onLongPress?: () => void;
  /** How long a finger stays down before the press is a long press, never a tap, in milliseconds; 500 by default. */
  delayLongPress?: number;
  /** A remote press while this control holds the focus, before the navigator moves: return true to keep it. */
  onKey?: (direction: Direction) => boolean;
  /** Where a remote move into this control's group lands, over the nearest control or the last one left. */
  preferred?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
  onHoverIn?: () => void;
  onHoverOut?: () => void;
  /** The control's own measured box. Forwarded from the host element, so a
   *  component that positions something against the control (a thumb, a lens)
   *  measures the control itself rather than paying a wrapper per item. */
  onLayout?: (event: LayoutChangeEvent) => void;
  autoFocus?: boolean;
  /** Filled with a handle that moves the remote's focus onto this control. */
  focusHandle?: Ref<FocusHandle>;
  disabled?: boolean;
  /** Controlled focus: the control leaves the navigator entirely and paints its
   *  focus states from this prop. */
  focused?: boolean;
  hitSlop?: number | Insets;
  /** A destination outside the app: the control renders as an `<a href>` on the
   *  browser targets, so it is a real link to open in a tab, copy or download.
   *  Ignored on the native platforms, which have no document. A route INSIDE the
   *  app is `asChild` instead, so the router owns the click. */
  href?: string;
  /** Reachable by the remote, but painting no interaction state: a control that
   *  is busy rather than unavailable. A spinner already says what is happening,
   *  and a hover highlight would promise a press that is not being taken. */
  inert?: boolean;
  /** Whether Tab stops here, defaulting to true. False for one of a roving set
   *  whose group is a single Tab stop and whose arrows move the focus inside it
   *  (a radio group). */
  tabbable?: boolean;
  focusScale?: number;
  /** Where the focus ring goes, or none. `true` and the default take the
   *  placement an enclosing `RingScope` names, falling back to `outside`; a
   *  placement names one outright, for a kit component placing its own parts.
   *  `false` paints no ring, and suppresses the browser's. A `<FocusRing>`
   *  inside moves the ring onto that part. */
  ring?: boolean | RingPlacement;
  style?: StyleProp<ViewStyle>;
  /**
   * One-off state layers, in the recipe vocabulary, merged over whatever `sv`
   * resolves. What `style` is to the rest state, this is to the others.
   */
  states?: Partial<Record<SvStateName, StyleDecl>>;
  /** The control's content, or a function of its live state. Under `asChild` it
   *  is instead the one element the control renders as, whose own children are
   *  the content. */
  children?: ReactNode | ((state: FocusState<R>) => ReactNode);
  label?: string;
  /** What the control IS to assistive tech. Defaults to `button`; a control
   *  with its own semantics (`switch`, `radio`, `tab`, ...) says so here and
   *  pairs it with `checked`/`selected`/`expanded` below. `option` and
   *  `gridcell` are not in React Native's union but pass through
   *  react-native-web to the ARIA role a listbox row or a grid's cell needs;
   *  native platforms read them as the nearest role they have. */
  role?: FocusRole;
  /** Which one of a set is the one being shown: the page a pagination row is on,
   *  the step a wizard is at. Browser targets only, where it is `aria-current`;
   *  React Native has no equivalent, and no screen reader on those platforms
   *  reads one. Saying it here rather than on a wrapper is what keeps a paged row
   *  from being one element per page deeper than it needs to be. */
  current?: FocusCurrent;
  /** `role="switch" | "checkbox" | "radio"` state, announced as `aria-checked`. */
  checked?: boolean | 'mixed';
  /** `role="tab"`/listbox-option state, announced as `aria-selected`. */
  selected?: boolean;
  /** A disclosure trigger's open state, announced as `aria-expanded`. */
  expanded?: boolean;
  /** A toggle button's on state (a filter chip, "Ma liste"), announced as
   *  `aria-pressed`. Not `selected`: that is a choice among options, this is a
   *  control that is switched on. */
  pressed?: boolean;
  /** Working on what it was last asked to do, announced as `aria-busy`. Pair it
   *  with `inert`, which is the same fact said to the eye. */
  busy?: boolean;
  /** Where a `role="adjustable"` control sits in its range: a resize seam, a
   *  volume rail. Without it the control announces as a slider with no value. */
  value?: AdjustableValue;
  ref?: Ref<ComponentRef<typeof View>>;
}

/** Resolves the recipe for one value of `pressed`, which is the only part of the
 *  state the outer render cannot see - a Pressable reports it from inside. */
type Resolve = (pressed: boolean) => ReturnType<AnySv>;

interface HostAt {
  setBox: (view: View | null) => void;
  label: string | undefined;
  onLayout: FocusableProps['onLayout'];
  role: FocusRole;
  a11yState: A11yState;
  style: StyleProp<ViewStyle>;
  focusedStyle: ViewStyle | undefined;
  hoveredStyle: ViewStyle | undefined;
  pressedStyle: StyleProp<ViewStyle>;
  animated: StyleProp<ViewStyle>;
  showRing: boolean;
  ringToken: RingToken;
  focused: boolean;
  focusVisible: boolean;
  hovered: boolean;
  pressed: boolean;
  onFocus: () => void;
  onBlur: () => void;
  onHoverIn: (event?: HoverEvent) => void;
  onHoverOut: (event?: HoverEvent) => void;
  onPointerDown: () => void;
  onPointerUp: () => void;
  resolve: Resolve;
  children: FocusableProps['children'];
}

interface TouchAt extends HostAt {
  webKeys: WebKeys;
  href: string | undefined;
  controlled: boolean;
  hitSlop: FocusableProps['hitSlop'];
  onPress: () => void;
  onLongPress: FocusableProps['onLongPress'];
  delayLongPress: FocusableProps['delayLongPress'];
}

/** Tab reachability, plus whichever activation keys the form underneath does
 *  not already answer, on the web; null elsewhere. */
type WebKeys = KeyProps;

export type {
  A11yState,
  FocusableProps,
  FocusCurrent,
  FocusHandle,
  FocusRole,
  FocusState,
  HostAt,
  HostElement,
  Resolve,
  TouchAt,
  WebKeys,
};
