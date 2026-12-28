import { typeSpec as textRoles, fontSizes as textSizes } from '#ui/core/tokens';
import type { IconProps } from '#ui/components/atoms/icon';
import { type StyleDecl, svFor, type Variant } from '#ui/core';
import { CONTROL } from '#ui/lib/field/field-shell';

/** The row's rhythm, shared by the root and the dimmable content wrapper. */
const CONTENT_GAP = 9;

/** The whole button design, declared once: fills, paddings and label metrics as
 *  `sv` slots rather than conditionals and parallel lookup maps at the call site. */
const buttonVariants = svFor<{
  root: StyleDecl;
  label: StyleDecl;
  icon: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    // Disabled fades each variant's fill and not the root: an element with opacity < 1 is its own
    // backdrop root, which blinds the <Frost> child.
    root: { row: true, center: true, gap: CONTENT_GAP, radius: 'md' },
    label: { text: 'label' },
    icon: { color: 'text', size: 20 },
  },
  variants: {
    variant: {
      primary: {
        root: {
          bg: 'accent',
          ':hover': { bg: 'accentHover' },
          ':press': { bg: 'accentPress' },
          ':disabled': { bg: 'accent/50' },
        },
        label: { color: 'accentInk' },
        icon: { color: 'accentInk' },
      },
      glass: {
        root: {
          bg: 'tint/10',
          border: 'borderStrong',
          ':hover': { bg: 'tint/18', borderColor: 'tint/30' },
          ':press': { bg: 'tint/26', borderColor: 'tint/38' },
          ':disabled': { bg: 'tint/5', border: 'tint/7' },
        },
      },
      ghost: {
        root: { bg: 'transparent', ':hover': { bg: 'tint/10' }, ':press': { bg: 'tint/18' } },
      },
      danger: {
        root: {
          bg: 'danger',
          ':hover': { bg: 'dangerHover' },
          ':press': { bg: 'dangerPress' },
          ':disabled': { bg: 'danger/50' },
        },
        label: { color: 'dangerInk' },
        icon: { color: 'dangerInk' },
      },
      dangerGhost: {
        root: { bg: 'transparent', ':hover': { bg: 'danger/14' }, ':press': { bg: 'danger/24' } },
        label: { color: 'danger' },
        icon: { color: 'danger' },
      },
      scrim: {
        root: {
          bg: 'bg/70',
          border: 'tint/15',
          ':hover': { bg: 'bg/80', borderColor: 'tint/26' },
          ':press': { bg: 'bg/88', borderColor: 'tint/34' },
          ':disabled': { bg: 'bg/35', border: 'tint/7' },
        },
      },
      outline: {
        root: {
          bg: 'tint/4',
          border: 'borderStrong',
          ':hover': { bg: 'tint/12', borderColor: 'tint/34' },
          ':press': { bg: 'tint/20', borderColor: 'tint/44' },
          ':disabled': { bg: 'tint/3', border: 'tint/8' },
        },
      },
    },
    active: { true: {} },
    size: {
      sm: {
        root: { py: CONTROL.sm.py, px: 16, minH: CONTROL.sm.height, radius: CONTROL.sm.radius },
        label: { fontSize: textRoles.meta.size, fontWeight: '600', lineHeight: CONTROL.sm.line },
        icon: { size: 16 },
      },
      md: {
        root: { py: CONTROL.md.py, px: 28, minH: CONTROL.md.height, radius: CONTROL.md.radius },
        label: { fontSize: textRoles.body.size, fontWeight: '700', lineHeight: CONTROL.md.line },
        icon: { size: 20 },
      },
      lg: {
        root: { py: 17, px: 38 },
        label: { fontSize: textSizes.controlTitle, fontWeight: '700' },
        icon: { size: 22 },
      },
      tv: {
        root: { py: CONTROL.tv.py, px: 40, minH: CONTROL.tv.height, radius: CONTROL.tv.radius },
        label: { fontSize: CONTROL.tv.fontSize, fontWeight: '700', lineHeight: CONTROL.tv.line },
        icon: { size: 22 },
      },
    },
    block: { true: { root: { self: 'stretch' } } },
  },
  compound: [
    {
      when: { variant: 'outline', active: true },
      style: {
        root: {
          bg: 'accentSoft',
          borderColor: 'accentWash/45',
          ':hover': { bg: 'accentSoftHover', borderColor: 'accentWash/60' },
          ':focus': { borderColor: 'transparent' },
          ':press': { bg: 'accentSoftHover', borderColor: 'accentWash/75' },
        },
        label: { color: 'accentText' },
        icon: { color: 'accentText' },
      },
    },
  ],
  defaults: { variant: 'primary', size: 'md', block: false, active: false },
});

type ButtonVariant = Variant<typeof buttonVariants, 'variant'>;
type ButtonSize = Variant<typeof buttonVariants, 'size'>;

const FROSTED = new Set<ButtonVariant>(['glass', 'outline', 'scrim']);

const UNFILLED = new Set<ButtonVariant>(['ghost', 'dangerGhost']);

export type { ButtonSize, ButtonVariant };
export { buttonVariants, CONTENT_GAP, FROSTED, UNFILLED };
