import { Text } from '#ui/components/atoms/text';
import { useChromeText } from '#ui/components/organisms/player/hooks/use-chrome-text.hook';
import { playerStyle } from '#ui/components/organisms/player/lib/style';
import { type StyleScope, sharedStyle, useStyleScope, useStyles } from '#ui/core';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { useT } from '#ui/services/i18n';
import type { Entry } from './entries';
import { MenuRow } from './menu-row.component';
import { panel } from './panel-style';

const gapOf = (marginTop: number, scope: StyleScope) =>
  sharedStyle(`menu-list:gap:${marginTop}`, { marginTop }, scope);

interface MenuListProps {
  /** The controls the transport row could not fit. They come first, under their
   *  own eyebrow and above a gap, so an action and a setting never read as one
   *  undifferentiated list. */
  moved: readonly Entry[];
  settings: readonly Entry[];
  /** The chrome's scaler (see ../../lib/metrics). */
  px: (n: number) => number;
}

export function MenuList({ moved, settings, px }: Readonly<MenuListProps>) {
  const s = useStyles(playerStyle);
  const rows = useStyles(panel);
  const scope = useStyleScope();
  const sized = useChromeText();
  const t = useT();
  const parted = moved.length > 0;

  return (
    <FocusColumn style={{ gap: px(12) }}>
      {parted ? (
        <Text style={[s.eyebrow, sized('eyebrow'), rows.loose]}>{t('player.movedControls')}</Text>
      ) : null}
      {[...moved, ...settings].map((entry, i) => (
        <MenuRow
          key={entry.id}
          entry={entry}
          autoFocus={i === 0}
          style={parted && i === moved.length ? gapOf(px(20), scope) : undefined}
        />
      ))}
    </FocusColumn>
  );
}
