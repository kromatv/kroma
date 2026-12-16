import type { SubjectId } from '@kromatv/client/media';
import { entryId, type HomeEntry } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  type ButtonProps,
  Focusable,
  Icon,
  mobileTypeSpec,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import type { ComponentType, ReactElement } from 'react';
import { type ListMark, useAppPlatform } from '#app/shared/platform/app-platform';
import { titleTarget } from './row-entry';

const PLAY_ICON = 'player-play-filled';

const sDefinition = styles({
  buttons: { row: true, align: 'center', gap: 14, w: '100%', maxW: 480, mt: 6 },
  play: { flex: true },
  listAction: { align: 'center', gap: 3, minW: 64, py: 4 },
  listLabel: { fontSize: mobileTypeSpec.small.size },
});

type ButtonLook = Pick<ButtonProps, 'icon' | 'variant' | 'style'>;

interface ActionProps extends ButtonLook {
  label: string;
  host: ReactElement;
  onPress: () => void;
}

function ActionButton({ host, ...button }: Readonly<ActionProps>) {
  return (
    <Button {...button} asChild>
      {host}
    </Button>
  );
}

interface EntryButtonProps extends ButtonLook {
  entry: HomeEntry;
  label: string;
}

/** A button that opens a title's page, a real link where the browser follows links. */
export function TitleButton({ entry, ...button }: Readonly<EntryButtonProps>) {
  const { TitleLink, openTitle } = useAppPlatform();
  const target = titleTarget(entry);
  return (
    <ActionButton {...button} host={<TitleLink {...target} />} onPress={() => openTitle(target)} />
  );
}

/** Play: a film plays, a show opens its page to choose an episode. */
export function PlayButton({ entry, ...button }: Readonly<Omit<EntryButtonProps, 'icon'>>) {
  const { PlayLink, PlayPress } = useAppPlatform();
  if (entry.type === 'show') {
    return <TitleButton {...button} entry={entry} icon={PLAY_ICON} />;
  }
  const { id } = entry.item;
  return (
    <PlayPress>
      {(play) => (
        <ActionButton
          {...button}
          icon={PLAY_ICON}
          host={<PlayLink id={id} />}
          onPress={() => play(id)}
        />
      )}
    </PlayPress>
  );
}

/** What a hero draws for a title's place on the viewer's list. */
export interface ListFaceProps {
  mark: ListMark;
}

function ListFace({ mark: { inList, toggle } }: Readonly<ListFaceProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const label = inList ? t('content.inList') : t('nav.myList');
  const tone = inList ? 'accentText' : 'white';

  return (
    <Focusable label={label} pressed={inList} onPress={toggle} style={s.listAction}>
      <Icon name={inList ? 'bookmark-filled' : 'bookmark'} size={24} thickness={2.2} color={tone} />
      <Text variant="meta" color={inList ? tone : 'white/80'} lines={1} style={s.listLabel}>
        {label}
      </Text>
    </Focusable>
  );
}

/** The title's place on the viewer's list, drawn by `Face`. */
export function ListToggle({
  id,
  Face,
}: Readonly<{ id: SubjectId; Face: ComponentType<ListFaceProps> }>) {
  const { MyList } = useAppPlatform();
  return <MyList id={id}>{(mark) => <Face mark={mark} />}</MyList>;
}

/** Play, or Resume once `progress` says it started, a show's opening its page, and My List. */
export function BillboardActions({
  entry,
  progress,
}: Readonly<{ entry: HomeEntry; progress?: number | null }>) {
  const s = useStyles(sDefinition);
  const t = useT();

  return (
    <Box style={s.buttons}>
      <PlayButton
        entry={entry}
        label={progress ? t('player.resume') : t('player.play')}
        style={s.play}
      />
      <ListToggle id={entryId(entry)} Face={ListFace} />
    </Box>
  );
}
