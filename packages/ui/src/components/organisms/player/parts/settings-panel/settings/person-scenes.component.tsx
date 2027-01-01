import type { Stretch } from '@kromatv/client/media';
import { Avatar } from '#ui/components/atoms/avatar';
import { Box } from '#ui/components/atoms/box';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import {
  covers,
  lengthOf,
  middleOf,
  type PersonSeen,
} from '#ui/components/organisms/player/lib/on-screen';
import { StoryboardThumb } from '#ui/components/organisms/player/parts/storyboard-thumb';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { formatDuration, formatTimecode } from '#ui/lib/language/intl';
import { useT } from '#ui/services/i18n';
import type { StoryboardTile } from '#ui/services/storyboard.hook';
import { tileAcross } from '#ui/services/storyboard-tile';
import { panel } from './panel-style';
import { usePanelText } from './panel-text.hook';
import { SelectRow } from './select-row.component';

const THUMB_W = 96;

interface PersonScenesProps {
  person: PersonSeen;
  /** The second the film is at. */
  cur: number;
  /** The storyboard frame at a second, for each scene's picture. */
  tileAt: (sec: number) => StoryboardTile | null;
  onScene: (scene: Stretch) => void;
  /** Opens their own page. Without it the row that does is left out. */
  onPerson?: (person: PersonSeen) => void;
}

/** One person of the cast: who they play, the way to their page and every scene they
 *  are in. */
function PersonScenes({ person, cur, tileAt, onScene, onPerson }: Readonly<PersonScenesProps>) {
  const t = useT();
  const text = usePanelText();
  return (
    <FocusColumn style={panel.panelList}>
      <Identity person={person} />
      {onPerson ? (
        <SelectRow
          label={t('player.onScreenPage')}
          autoFocus
          trailing={<Icon name="chevron-right" size={20} color="text/50" />}
          onActivate={() => onPerson(person)}
        />
      ) : null}
      <Text style={[text.section, panel.loose, panel.part]}>{t('player.onScreenScenes')}</Text>
      {person.seen.map((scene, at) => (
        <SceneRow
          key={scene.startMs}
          scene={scene}
          tile={tileAcross(tileAt(middleOf(scene)), THUMB_W)}
          playing={covers(scene, cur * 1000)}
          autoFocus={!onPerson && at === 0}
          onScene={onScene}
        />
      ))}
    </FocusColumn>
  );
}

interface SceneRowProps extends Pick<PersonScenesProps, 'onScene'> {
  scene: Stretch;
  tile: StoryboardTile | null;
  playing: boolean;
  autoFocus: boolean;
}

function SceneRow({ scene, tile, playing, autoFocus, onScene }: Readonly<SceneRowProps>) {
  const t = useT();
  return (
    <SelectRow
      label={formatTimecode(scene.startMs / 1000)}
      sub={formatDuration(t, lengthOf(scene))}
      selected={playing}
      autoFocus={autoFocus}
      leading={tile ? <StoryboardThumb tile={tile} /> : null}
      onActivate={() => onScene(scene)}
    />
  );
}

function Identity({ person }: Readonly<Pick<PersonScenesProps, 'person'>>) {
  const text = usePanelText();
  const size = useEntryDefaults().size === 'tv' ? 96 : 72;
  const { name, character, photo } = person;
  return (
    <Box row align="center" gap={16} style={panel.loose}>
      <Avatar name={name} src={photo} size={size} circle />
      <Box flex minW={0}>
        <Text style={text.heading}>{name}</Text>
        {character ? <Text style={text.value}>{character}</Text> : null}
      </Box>
    </Box>
  );
}

export type { PersonScenesProps };
export { PersonScenes };
