import { entryId, entryTitle, type HomeEntry } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, type ButtonProps, IconButton, styles } from '@kromatv/ui/kit';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { type ListFaceProps, ListToggle, PlayButton } from '../billboard-actions.component';
import { ListIcon } from '../list-icon.component';
import { titleTarget } from '../row-entry';
import type { SlidesSize } from './title-slides.component';

const ROUND = 56;

const s = styles({
  actions: { row: true, align: 'center', gap: 10 },
  across: { w: '100%', maxW: 440 },
  play: { minW: 180, minH: ROUND, radius: 'pill' },
  filling: { grow: 1 },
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
  /** Narrow, Play fills the line the two others leave. Wide, it is as wide as its words. */
  size: SlidesSize;
  /** How much Play stands out. Defaults to the one main action of a page. */
  variant?: ButtonProps['variant'];
}

/** The ways into the title in view, which stay in place while the pictures turn. */
export function OpeningActions(props: Readonly<OpeningActionsProps>) {
  const { entry, progress, size, variant } = props;
  const t = useT();
  const narrow = size === 'narrow';

  return (
    <Box style={[s.actions, narrow ? s.across : null]}>
      <PlayButton
        entry={entry}
        size="lg"
        variant={variant}
        label={progress ? t('player.resume') : t('player.play')}
        style={[s.play, narrow ? s.filling : null]}
      />
      <ListToggle id={entryId(entry)} Face={RoundListIcon} />
      <MoreRound entry={entry} />
    </Box>
  );
}
