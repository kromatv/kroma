import type { ComponentRef, ReactNode, Ref } from 'react';
import type { View } from 'react-native';
import { Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { Icon, type IconName, type IconProps } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { type StyleDecl, svFor } from '#ui/core';
import { fontSizes as textSizes, typeSpec as textRoles } from '#ui/core/tokens';
import { useNavPill } from './nav-pill-context';
import { useItemPlace } from './use-item-place.hook';

/** A kit glyph by name, or a host's own component handed the item's current ink. */
type NavPillIcon = IconName | ((ink: string) => ReactNode);

// `color` is required rather than picked straight off IconProps: an item's ink
// is also handed to a host's own glyph component, which takes a string.
const navPillItemVariants = svFor<{
  root: StyleDecl;
  label: StyleDecl;
  icon: { color: string } & Pick<IconProps, 'size' | 'thickness'>;
}>()({
  slots: {
    root: { align: 'center', radius: 'pill' },
    label: { fontWeight: '700', letterSpacing: 0.2, color: 'textMuted' },
    icon: { color: 'glyph', thickness: 1.9 },
  },
  variants: {
    size: {
      tv: {
        root: { row: true, gap: 9, px: 18, py: 11 },
        label: { fontSize: textRoles.metaTv.size },
        icon: { size: 28 },
      },
      sm: {
        root: { center: true, flex: true, gap: 3, px: 10, py: 10, minW: 44, minH: 44 },
        label: { fontSize: textSizes.caption, shrink: 0 },
        icon: { size: 24, color: 'text' },
      },
    },
    /** Under the lens: the current section, or the one a slide is previewing.
     *  It stays amber while focused, so only an unlit item brightens. */
    lit: {
      true: { label: { color: 'accentText' }, icon: { color: 'accentText' } },
      false: {
        label: { ':focus': { color: 'text' } },
        icon: { ':focus': { color: 'text' } },
      },
    },
    /** The active item already wears the lens, so it takes no focus wash on top. */
    active: { true: {}, false: { root: { ':focus': { bg: 'tint/10' } } } },
  },
  defaults: { size: 'tv', lit: false, active: false },
});

interface NavPillItemProps extends Omit<
  FocusableProps,
  'children' | 'onPress' | 'label' | 'style'
> {
  icon: NavPillIcon;
  /** The item's accessible name, and the word under its glyph wherever the
   *  Root's label policy shows one. */
  label: string;
  /** The current section. At most one item should say so. */
  active?: boolean;
  onPress: () => void;
  ref?: Ref<ComponentRef<typeof View>>;
}

function Glyph({
  icon,
  look,
}: Readonly<{
  icon: NavPillIcon;
  look: { color: string } & Pick<IconProps, 'size' | 'thickness'>;
}>) {
  return typeof icon === 'string' ? <Icon name={icon} {...look} /> : icon(look.color);
}

/** One section of the switcher. The WHOLE item is the control: one D-pad stop,
 *  a pointer hit area the size of the capsule's cell, and the lens travelling
 *  under it rather than a second pressable on top. */
function Item({ icon, label, active = false, onPress, ref, ...focus }: Readonly<NavPillItemProps>) {
  const { size, labels, hover } = useNavPill('Item');
  const { id, onLayout } = useItemPlace({ label, active, disabled: focus.disabled, onPress });

  // Only the ink follows the finger; the label stays with `active`, so the
  // geometry under the finger is stable by construction.
  const lit = hover === null ? active : hover === id;
  const named = labels === 'all' || (labels === 'active' && active);

  return (
    <Focusable
      {...focus}
      ref={ref}
      onLayout={onLayout}
      onPress={onPress}
      label={label}
      role="tab"
      selected={active}
      focusScale={1.04}
      sv={navPillItemVariants}
      vars={{ size, lit, active }}
    >
      {({ slots }) => (
        <>
          <Glyph icon={icon} look={slots.icon} />
          {named ? (
            <Text style={slots.label} lines={1}>
              {label}
            </Text>
          ) : null}
        </>
      )}
    </Focusable>
  );
}

export type { NavPillIcon, NavPillItemProps };
export { Item, navPillItemVariants };
