import type { Stretch } from '@kromatv/client/media';
import {
  type OnScreenData,
  type OnScreenPart,
  onScreenParts,
  type PersonSeen,
  sceneLength,
  sceneMiddle,
  songFacts,
  type StoryboardTile,
  StoryboardThumb,
  tileAcross,
} from '@kromatv/ui';
import { Avatar, Box, Icon, ListRow, styles, Text } from '@kromatv/ui/kit';
import { formatDuration, formatTimecode } from '@kromatv/ui/intl';
import { useState } from 'react';
import { SheetTitle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { spacing, type } from '#mobile/lib/theme';
import { PlayerPanel } from './player-panel.component';
import { SubHeader } from './track-sheet-rows.component';

const FACE = 40;
const THUMB_W = 72;

interface SceneSheetProps {
  visible: boolean;
  data: OnScreenData;
  /** The second the film is at. */
  cur: number;
  tileFor: (sec: number) => StoryboardTile | null;
  onSeek: (sec: number) => void;
  /** Opens somebody's own page. Without it nobody has one. */
  onPerson?: (person: PersonSeen) => void;
  onClose: () => void;
}

/** The phone's list of who is on screen and what is heard. Somebody opens their scenes,
 * and a scene or a song goes to where it starts. */
export function SceneSheet({ visible, onSeek, onClose, ...list }: Readonly<SceneSheetProps>) {
  const [person, setPerson] = useState<PersonSeen | null>(null);
  const back = () => setPerson(null);
  const close = () => {
    back();
    onClose();
  };
  const goTo = ({ startMs }: Stretch) => {
    onSeek(startMs / 1000);
    close();
  };
  return (
    <PlayerPanel visible={visible} onClose={close} onRequestClose={person ? back : close}>
      {person ? (
        <PersonView person={person} {...list} onBack={back} onScene={goTo} />
      ) : (
        <Everything data={list.data} cur={list.cur} onOpen={setPerson} onSong={goTo} />
      )}
    </PlayerPanel>
  );
}

interface EverythingProps extends Pick<SceneSheetProps, 'data' | 'cur'> {
  onOpen: (person: PersonSeen) => void;
  onSong: (song: Stretch) => void;
}

function Everything({ data, cur, ...part }: Readonly<EverythingProps>) {
  const t = useT();
  const [parts] = useState(() => onScreenParts(data, cur * 1000));
  return (
    <Box style={s.parts}>
      <SheetTitle>{t('player.onScreen')}</SheetTitle>
      {parts.map((each) => (
        <Part key={each.title} {...each} {...part} />
      ))}
    </Box>
  );
}

type PartProps = OnScreenPart & Pick<EverythingProps, 'onOpen' | 'onSong'>;

function Part({ title, cast, songs, onOpen, onSong }: Readonly<PartProps>) {
  const t = useT();
  return (
    <Box style={s.part}>
      <Text style={s.partTitle}>{t(title)}</Text>
      {cast.length + songs.length === 0 ? (
        <Text style={s.nobody}>{t('player.onScreenNobody')}</Text>
      ) : (
        <ListRow.Group>
          {cast.map((person) => (
            <PersonRow key={person.id} person={person} says={person.name} onPress={onOpen} />
          ))}
          {songs.map((song) => (
            <ListRow.Root
              key={song.startMs}
              icon="music"
              chevron={false}
              onPress={() => onSong(song)}
            >
              <ListRow.Label>{song.title}</ListRow.Label>
              <ListRow.Hint lines={1}>{songFacts(song)}</ListRow.Hint>
            </ListRow.Root>
          ))}
        </ListRow.Group>
      )}
    </Box>
  );
}

interface PersonRowProps {
  person: PersonSeen;
  says: string;
  onPress: (person: PersonSeen) => void;
}

function PersonRow({ person, says, onPress }: Readonly<PersonRowProps>) {
  const { name, photo, character } = person;
  return (
    <ListRow.Root onPress={() => onPress(person)}>
      <ListRow.Leading>
        <Avatar name={name} src={photo} size={FACE} circle />
      </ListRow.Leading>
      <ListRow.Label>{says}</ListRow.Label>
      {character ? <ListRow.Hint lines={1}>{character}</ListRow.Hint> : null}
    </ListRow.Root>
  );
}

interface PersonViewProps extends Pick<SceneSheetProps, 'tileFor' | 'onPerson'> {
  person: PersonSeen;
  onBack: () => void;
  onScene: (scene: Stretch) => void;
}

function PersonView({ person, tileFor, onPerson, onBack, onScene }: Readonly<PersonViewProps>) {
  const t = useT();
  return (
    <Box style={s.parts}>
      <SubHeader title={person.name} onBack={onBack} />
      {onPerson ? (
        <ListRow.Group>
          <PersonRow person={person} says={t('player.onScreenPage')} onPress={onPerson} />
        </ListRow.Group>
      ) : null}
      <Box style={s.part}>
        <Text style={s.partTitle}>{t('player.onScreenScenes')}</Text>
        <ListRow.Group>
          {person.seen.map((scene) => (
            <SceneRow key={scene.startMs} scene={scene} tileFor={tileFor} onScene={onScene} />
          ))}
        </ListRow.Group>
      </Box>
    </Box>
  );
}

type SceneRowProps = Pick<PersonViewProps, 'tileFor' | 'onScene'> & { scene: Stretch };

function SceneRow({ scene, tileFor, onScene }: Readonly<SceneRowProps>) {
  const t = useT();
  const tile = tileAcross(tileFor(sceneMiddle(scene)), THUMB_W);
  return (
    <ListRow.Root chevron={false} onPress={() => onScene(scene)}>
      <ListRow.Leading>
        {tile ? <StoryboardThumb tile={tile} /> : <Icon name="player-play" size={22} />}
      </ListRow.Leading>
      <ListRow.Label>{formatTimecode(scene.startMs / 1000)}</ListRow.Label>
      <ListRow.Hint>{formatDuration(t, sceneLength(scene))}</ListRow.Hint>
    </ListRow.Root>
  );
}

const s = styles({
  parts: { gap: spacing.md },
  part: { gap: spacing.sm },
  partTitle: { ...type.section, px: spacing.sm },
  nobody: { ...type.caption, px: spacing.sm },
});
