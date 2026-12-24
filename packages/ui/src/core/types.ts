// The recipe's type surface.

import type { ImageStyle, TextStyle, ViewStyle } from 'react-native';
import type { Responsive } from '#ui/core/breakpoint-cascade';
import type { TextStyleProps } from '#ui/core/shorthand-resolve';
import type { BoxStyleProps, TextLayoutProps } from '#ui/core/shorthands';
import type { SvState, SvStateName } from '#ui/core/states';
import type { BreakpointName } from '#ui/core/tokens/layout';
import type { WebStyle } from '#ui/core/web-style';

// All three, not TextStyle alone: the tvos fork types some properties
// differently, so a plain TextStyle there satisfies neither a View nor a Text,
// and a resolved slot is routinely shared between an <Image> and the <View> that
// stands in for it while it loads. The one property the three disagree on is
// `overflow`, where the intersection drops `'scroll'`; nothing in the repo sets
// that on a style, and a scrolling container is a <ScrollView> here.
export type AnyStyle = ViewStyle & TextStyle & ImageStyle;

declare const PAINTED: unique symbol;

type Vocabulary = BoxStyleProps & Pick<TextLayoutProps, 'textAlign'>;

type Plain = Omit<AnyStyle, keyof Vocabulary | keyof WebStyle> & {
  [K in keyof Vocabulary]?:
    | Vocabulary[K]
    | (K extends keyof AnyStyle ? AnyStyle[K] : never)
    | (K extends keyof WebStyle ? WebStyle[K] : never);
} & TextStyleProps &
  Omit<WebStyle, keyof Vocabulary>;

type Values = { [K in keyof Plain]-?: Exclude<Plain[K], undefined | { base: unknown }> };

/** A style in the kit's vocabulary. Every key takes one value, or one per
 *  breakpoint: `fontSize: { base: 20, md: 24 }`. A key both vocabularies name
 *  takes either spelling: the shorthand adds to what React Native accepts, never
 *  subtracts, so a slot handed a plain `TextStyle` is still a legal declaration. */
export type StyleDecl = { [K in keyof Values]?: Responsive<Values[K]> } & {
  readonly [PAINTED]?: true;
};

/** One value per condition, a breakpoint or an interaction state:
 *  `bg: { base: 'accent', hover: 'accentHover' }`. */
export type Conditions<V> = { [C in BreakpointName | SvStateName]?: V };

/** One layer of a recipe: a style that also says what each interaction state
 *  changes, per key (`bg: { base, hover }`) or together (`_hover: { … }`). */
export type StatefulDecl = { [K in keyof Values]?: Values[K] | Conditions<Values[K]> } & {
  [S in SvStateName as `_${S}`]?: StyleDecl;
};

/** What one slot is declared with: a painted slot takes a recipe's layer, a slot
 *  that feeds a component takes its props, per state too. */
export type Decl<T> = typeof PAINTED extends keyof T
  ? StatefulDecl
  : T & { [S in SvStateName as `_${S}`]?: T };

/** The slots of a recipe and what each feeds, e.g.
 *  `{ root: StyleDecl; icon: IconProps }`. Naming the props type is what makes a
 *  typo in a glyph's colour a compile error. */
export type SlotShapes = Record<string, object>;

export interface HasRoot {
  root: object;
}

// Partial: a variant option paints keys the base never mentioned.
export type Layer<P extends SlotShapes> = { [K in keyof P]?: Partial<Decl<P[K]>> };

/** The groups of a recipe and the names of their options. A recipe infers these
 *  alone and checks each option against the layer it declares, which is what
 *  makes a misspelt key an error where it is written. */
export type VariantGroups = Record<string, Record<string, unknown>>;

/**
 * A group spelled `true`/`false` also accepts a real boolean, so a caller writes
 * `active` rather than `active ? 'true' : 'false'`.
 *
 * Both spellings stay legal whichever options the group declares: one that names
 * only `true` still has to take `false` from a caller, since the absent option
 * is exactly what "off" resolves to.
 */
export type VariantPicks<V> = {
  [K in keyof V]?: keyof V[K] extends 'true' | 'false' ? boolean | 'true' | 'false' : keyof V[K];
};

export interface CompoundVariant<V, L> {
  when: VariantPicks<V>;
  style: L;
}

interface Variants<V, L> {
  variants?: { readonly [G in keyof V]: { readonly [O in keyof V[G]]: L } };
  compound?: readonly CompoundVariant<NoInfer<V>, L>[];
  defaults?: NoInfer<VariantPicks<V>>;
}

/** The slots a recipe names, each with the style it starts from. */
export interface SvConfig<P extends SlotShapes, V> extends Variants<V, Layer<P>> {
  slots: { [K in keyof P]: Decl<P[K]> };
}

/** The single-slot config. `base` is sugar for `slots: { root }` and lets every
 *  layer drop the slot name; the result still comes back under `.root`. */
export interface SvFlatConfig<V> extends Variants<V, StatefulDecl> {
  base: StatefulDecl;
}

type SlotsOf<N extends string> = { [K in [N] extends [never] ? 'root' : N]: StyleDecl };

type LayerOf<N extends string> = [N] extends [never]
  ? StatefulDecl
  : { readonly [K in N]?: StatefulDecl };

/** What `sv` takes: `base` for one slot, or `slots` for several. One type over
 *  the names rather than two overloads, so an error is reported on the key that
 *  is wrong instead of on the whole call. */
export type RecipeInput<N extends string, V> = Variants<V, LayerOf<NoInfer<N>>> & {
  slots?: { readonly [K in N]: StatefulDecl };
} & ([NoInfer<N>] extends [never] ? { base: StatefulDecl } : { base?: never });

export type SvOf<N extends string, V> = SvFn<SlotsOf<N>, V>;

// Keyed on the marker rather than on assignability: every props shape whose
// keys are all optional (`Pick<AvatarProps, 'size'>`) is mutually assignable
// with StyleDecl, so testing that collapsed it into a style.
type Out<T> = typeof PAINTED extends keyof T ? AnyStyle : T;

export type Resolved<P extends SlotShapes> = { readonly [K in keyof P]: Readonly<Out<P[K]>> };

export type SvFn<P extends SlotShapes, V> = ((
  variants?: VariantPicks<V>,
  state?: SvState,
) => Resolved<P>) & {
  options: { [K in keyof V]: (keyof V[K])[] };
  defaults: VariantPicks<V>;
  slots: readonly (keyof P)[];
};

/**
 * The variant props of a compiled recipe, cva-style:
 *
 *   interface ButtonProps extends VariantProps<typeof buttonVariants> { ... }
 *
 * Derived rather than retyped, so adding an option to the recipe updates every
 * consumer's type with no second list to edit.
 *
 * A conditional with `infer`, not `Parameters<F>`: a function-typed constraint
 * on `F` would make `Parameters` resolve against the constraint's `never`
 * parameter rather than the recipe's own, and every option would collapse.
 */
export type VariantProps<F> = F extends (variants?: infer VP, state?: SvState) => unknown
  ? NonNullable<VP>
  : never;

/** One group's option union, for the prop a component documents individually:
 *  `Variant<typeof buttonVariants, 'size'>` is `'sm' | 'md' | 'lg' | 'tv'`. */
export type Variant<F, G extends keyof VariantProps<F>> = NonNullable<VariantProps<F>[G]>;

/** What the workbench reads to derive a story's controls, so the variant map is
 *  the only source and there is no second list to keep in sync. */
export interface VariantSource {
  options: Record<string, readonly string[]>;
  defaults: Record<string, PropertyKey | boolean | undefined>;
}

/**
 * Any compiled recipe, for a component that takes one without knowing its slots.
 *
 * The parameter is `never` because a function is only assignable to another
 * whose parameters are wider, and a recipe's own parameter is the narrow union
 * of its option names. `root` is required: it is the slot a host component
 * paints itself with, so a recipe without one is rejected where it is passed
 * rather than painting nothing where it renders.
 */
export type AnySv = {
  (variants?: never, state?: SvState): HasRoot & Record<string, object>;
  slots: readonly string[];
};
