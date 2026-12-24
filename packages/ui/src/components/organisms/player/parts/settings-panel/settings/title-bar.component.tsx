import { Box } from '#ui/components/atoms/box';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import { BackButton } from '#ui/components/molecules/back-button';
import { type StyleScope, sharedStyle, style, useStyleScope } from '#ui/core';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { useT } from '#ui/services/i18n';

const TITLE = 38;
const SUB_VIEW_TITLE = 28;

const AT_THE_END = style({ marginStart: 'auto' });

const titleOf = (fontSize: number, scope: StyleScope) =>
  sharedStyle(`title-bar:size:${fontSize}`, { fontSize, flexShrink: 1 }, scope);

interface TitleBarProps {
  title: string;
  /** Absent in the menu, which has nothing above it. Up from the first row of a
   *  sub-view reaches it like any control. */
  back?: () => void;
  /** Absent unless the panel covers the stage: there is no scrim left to tap
   *  then, and a finger has no Back key. */
  onClose?: () => void;
  px: (n: number) => number;
}

/** The panel's top line: where it is, the way back, and the way out. */
export function TitleBar({ title, back, onClose, px }: Readonly<TitleBarProps>) {
  const scope = useStyleScope();
  const t = useT();
  const near = useEntryDefaults().size !== 'tv';
  const size = back && near ? SUB_VIEW_TITLE : TITLE;

  return (
    <Box row align="center" gap={px(18)} mb={px(18)}>
      {back ? (
        <BackButton variant="glass" diameter={px(46)} onPress={back} label={t('player.back')} />
      ) : null}
      <Text lines={2} variant="h1" style={titleOf(px(size), scope)}>
        {title}
      </Text>
      {onClose ? (
        // Pointer-only, controlled at `false`: the remote leaves with Back.
        <IconButton
          variant="ghost"
          diameter={px(44)}
          icon="x"
          glyph={px(20)}
          focused={false}
          hitSlop={6}
          style={AT_THE_END}
          onPress={onClose}
          label={t('common.close')}
        />
      ) : null}
    </Box>
  );
}
