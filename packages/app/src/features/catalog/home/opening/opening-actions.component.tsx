import { entryId, entryTitle, type HomeEntry } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, type ButtonProps, IconButton, styles } from '@kromatv/ui/kit';
import type { StyleProp, ViewStyle } from 'react-native';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { type ListFaceProps, ListToggle, PlayButton } from '../billboard-actions.component';
import { ListIcon } from '../list-icon.component';
import { titleTarget } from '../row-entry';

const ROUND = 56;

const s = styles({
  actions: { row: true, align: 'center', gap: 10 },
  play: { grow: 1, minW: 180, minH: ROUND, radius: 'pill' },
});

const RoundListIcon = (face: Readonly<ListFaceProps>) => <ListIcon {...face} diameter={ROUND} />;

function MoreRound({ entry }: Readonly<{ entry: HomeEntry }>) {
  const t = useT();
  const { TitleLink, openTitle } = useAppPlatform();
  const target = titleTarget(entry);

  return (
    <IconButton
      icon="info-circle"
      variant="glass"
      diameter={ROUND}
      label={`${t('content.moreInfo')}, ${entryTitle(entry)}`}
      onPress={() => openTitle(target)}
      asChild
    >
      <TitleLink {...target} />
    </IconButton>
  );
}

interface OpeningActionsProps {
  entry: HomeEntry;
  progress: number | null;
  /** How much Play stands out. Defaults to the one main action of a page. */
  variant?: ButtonProps['variant'];
  style?: StyleProp<ViewStyle>;
}

/** The ways into the title in view, which stay in place while the pictures turn. */
export function OpeningActions(props: Readonly<OpeningActionsProps>) {
  const { entry, progress, variant, style } = props;
  const t = useT();

  return (
    <Box style={[s.actions, style]}>
      <PlayButton
        entry={entry}
        size="lg"
        variant={variant}
        label={progress ? t('player.resume') : t('player.play')}
        style={s.play}
      />
      <ListToggle id={entryId(entry)} Face={RoundListIcon} />
      <MoreRound entry={entry} />
    </Box>
  );
}
