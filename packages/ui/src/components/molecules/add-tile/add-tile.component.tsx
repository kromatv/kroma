import { typeSpec as textRoles, fontSizes as textSizes } from '#ui/core/tokens';
import type { StyleProp, ViewStyle } from 'react-native';
import { AVATAR_ROUNDNESS } from '#ui/components/atoms/avatar';
import { Focusable, type FocusableProps, FocusRing } from '#ui/components/atoms/focusable';
import { Frost } from '#ui/components/atoms/frost';
import { Icon, type IconProps } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { type StyleDecl, svFor } from '#ui/core';
import { CONTROL } from '#ui/lib/field/field-shell';

type AddTileSize = 'md' | 'tv';

// The well is exactly an <Avatar>'s box, because that is what it sits beside:
// same side, and the same corner RATIO, so the dashed square and the profile
// pictures either side of it round identically at either scale.
const WELL = { md: 104, tv: 146 } as const;

function corner(size: AddTileSize): number {
  return Math.round(WELL[size] * AVATAR_ROUNDNESS);
}

const addTileVariants = svFor<{
  root: StyleDecl;
  well: StyleDecl;
  glyph: Pick<IconProps, 'color' | 'size' | 'thickness'>;
  label: StyleDecl;
}>()({
  slots: {
    // The whole column is the control: one focus stop, and a hit area that
    // includes the caption rather than only the square above it.
    root: { align: 'center' },
    well: {
      center: true,
      borderStyle: 'dashed',
      borderWidth: 2,
      border: 'tint/35',
      // The same glass every other control wears (lib/field-shell): the
      // translucent well, the hairline lift, and a <Frost> under it. Over
      // artwork the dashes need something behind them to read against, and
      // borrowing the control fill is what keeps this tile in the same family
      // as the field and the keys rather than inventing a third surface.
      bg: CONTROL.md.bg,
    },
    // A SOLID ink, never an alpha: the plus is two crossing strokes, and a
    // translucent colour double-paints where they overlap into a brighter knot
    // at the centre.
    glyph: {
      color: 'chromeMuted',
      _hover: { color: 'accentText' },
      _focus: { color: 'accentText' },
    },
    label: { color: 'text/80', fontWeight: '500', textAlign: 'center' },
  },
  variants: {
    size: {
      md: {
        root: { gap: 6 },
        well: { w: WELL.md, h: WELL.md, radius: corner('md') },
        glyph: { size: 34 },
        label: { fontSize: textRoles.label.size },
      },
      tv: {
        root: { gap: 12 },
        well: { w: WELL.tv, h: WELL.tv, radius: corner('tv') },
        glyph: { size: 46 },
        label: { fontSize: textSizes.largeLabel },
      },
    },
  },
  defaults: { size: 'tv' },
});

interface AddTileProps extends Omit<FocusableProps, 'children' | 'style'> {
  /** Names the control, and is drawn under the tile. Both, from one string:
   *  the caption IS the accessible name, so they cannot drift apart. */
  label: string;
  size?: AddTileSize;
  /** The glyph, for a row that adds something other than a profile. */
  icon?: 'plus' | 'server' | 'device-tv';
  style?: StyleProp<ViewStyle>;
}

/**
 * The trailing "add" tile of a profile or server row: a dashed square with a plus
 * and a label under it, one control with one focus stop and one hit area.
 *
 * ```tsx
 * <AddTile label={t('profiles.addProfile')} onPress={() => nav.go('addProfile')} />
 * ```
 */
function AddTile({ label, size = 'tv', icon = 'plus', style, ...focus }: Readonly<AddTileProps>) {
  return (
    <Focusable
      {...focus}
      label={label}
      focusScale={size === 'tv' ? 1.07 : 1.04}
      sv={addTileVariants}
      vars={{ size }}
      style={style}
    >
      {({ slots }) => (
        <>
          <Frost>
            <FocusRing style={slots.well}>
              <Icon name={icon} thickness={1.6} {...slots.glyph} />
            </FocusRing>
          </Frost>
          <Text style={slots.label}>{label}</Text>
        </>
      )}
    </Focusable>
  );
}

export type { AddTileProps, AddTileSize };
export { AddTile, addTileVariants };
