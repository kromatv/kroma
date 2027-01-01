import type { SongHeard, Stretch } from '@kromatv/client/media';
import { type Ref, useImperativeHandle, useState } from 'react';
import { Avatar } from '#ui/components/atoms/avatar';
import { Box } from '#ui/components/atoms/box';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import type { PanelHandle } from '#ui/components/organisms/player/lib/nav';
import {
  type OnScreenData,
  type OnScreenPart,
  onScreenParts,
  type PersonSeen,
  songFacts,
} from '#ui/components/organisms/player/lib/on-screen';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { FreshFocus } from '#ui/lib/focus/fresh-focus.component';
import { useT } from '#ui/services/i18n';
import { panel } from './panel-style';
import { usePanelText } from './panel-text.hook';
import { PersonScenes, type PersonScenesProps } from './person-scenes.component';
import { SelectRow } from './select-row.component';

interface OnScreenPanelProps extends Pick<PersonScenesProps, 'tileAt' | 'onPerson'> {
  data: OnScreenData;
  /** The second the film is at. */
  cur: number;
  /** Goes to a second of the film. */
  onSeek: (sec: number) => void;
  ref?: Ref<PanelHandle>;
}

/** Everybody seen in the film and every song heard in it, those of the moment it opens
 *  at first: the rows stay where they are while the film goes on. Somebody opens their
 *  scenes and a song goes to where it starts. */
function OnScreenPanel({ data, cur, onSeek, ref, ...scenes }: Readonly<OnScreenPanelProps>) {
  const { person, open, last } = useOpenPerson(ref);
  const goTo = ({ startMs }: Stretch) => onSeek(startMs / 1000);

  return (
    <FreshFocus key={person?.id ?? 'everybody'}>
      {person ? (
        <PersonScenes person={person} cur={cur} onScene={goTo} {...scenes} />
      ) : (
        <Everything data={data} cur={cur} last={last} onOpen={open} onSong={goTo} />
      )}
    </FreshFocus>
  );
}

function useOpenPerson(ref?: Ref<PanelHandle>) {
  const [person, setPerson] = useState<PersonSeen | null>(null);
  const [last, setLast] = useState<string | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      onKey: (key) => {
        if (!person || key !== 'Back') {
          return false;
        }
        setPerson(null);
        return true;
      },
    }),
    [person],
  );

  const open = (chosen: PersonSeen) => {
    setLast(chosen.id);
    setPerson(chosen);
  };
  return { person, open, last };
}

interface EverythingProps extends Pick<OnScreenPanelProps, 'data' | 'cur'> {
  /** Who was opened last, for the list to come back on them. */
  last: string | null;
  onOpen: (person: PersonSeen) => void;
  onSong: (song: SongHeard) => void;
}

const keyOf = ({ startMs }: SongHeard) => `song ${startMs}`;

function Everything({ data, cur, last, ...rows }: Readonly<EverythingProps>) {
  const [parts] = useState(() => onScreenParts(data, cur * 1000));
  const first = parts.flatMap(({ cast, songs }) => [
    ...cast.map(({ id }) => id),
    ...songs.map(keyOf),
  ]);
  const start = last ?? first[0];

  return (
    <FocusColumn style={panel.panelList}>
      {parts.map((part) => (
        <Part key={part.title} {...part} start={start} {...rows} />
      ))}
    </FocusColumn>
  );
}

interface PartProps extends OnScreenPart, Pick<EverythingProps, 'onOpen' | 'onSong'> {
  /** The row the list opens on. */
  start?: string;
}

function Part({ title, cast, songs, start, onOpen, onSong }: Readonly<PartProps>) {
  const t = useT();
  return (
    <>
      <Text style={[usePanelText().section, panel.loose, panel.part]}>{t(title)}</Text>
      {cast.map((person) => (
        <PersonRow
          key={person.id}
          person={person}
          autoFocus={person.id === start}
          onOpen={onOpen}
        />
      ))}
      {songs.map((song) => (
        <SongRow key={song.startMs} song={song} autoFocus={keyOf(song) === start} onSong={onSong} />
      ))}
      {cast.length + songs.length === 0 ? <Nobody /> : null}
    </>
  );
}

function Nobody() {
  const t = useT();
  return <Text style={usePanelText().empty}>{t('player.onScreenNobody')}</Text>;
}

/** The side of what stands before a row's words. */
function useLead(): number {
  return useEntryDefaults().size === 'tv' ? 60 : 44;
}

interface PersonRowProps {
  person: PersonSeen;
  autoFocus: boolean;
  onOpen: (person: PersonSeen) => void;
}

function PersonRow({ person, autoFocus, onOpen }: Readonly<PersonRowProps>) {
  const { name, character, photo } = person;
  return (
    <SelectRow
      label={name}
      sub={character ?? undefined}
      autoFocus={autoFocus}
      leading={<Avatar name={name} src={photo} size={useLead()} circle />}
      trailing={<Icon name="chevron-right" size={20} color="text/50" />}
      onActivate={() => onOpen(person)}
    />
  );
}

interface SongRowProps {
  song: SongHeard;
  autoFocus: boolean;
  onSong: (song: SongHeard) => void;
}

function SongRow({ song, autoFocus, onSong }: Readonly<SongRowProps>) {
  const size = useLead();
  return (
    <SelectRow
      label={song.title}
      sub={songFacts(song)}
      autoFocus={autoFocus}
      leading={
        <Box w={size} h={size} center radius="md" bg="tint/8">
          <Icon name="music" size={Math.round(size / 2)} color="text" />
        </Box>
      }
      onActivate={() => onSong(song)}
    />
  );
}

export type { OnScreenPanelProps };
export { OnScreenPanel };
