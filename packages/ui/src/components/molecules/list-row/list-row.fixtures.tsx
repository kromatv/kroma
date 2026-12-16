import { Avatar } from '#ui/components/atoms/avatar';
import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import { Icon } from '#ui/components/atoms/icon';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { Menu } from '#ui/components/organisms/menu';
import { stillArt } from '#ui/lib/image/sample-art';
import { ListRow } from './list-row.component';

export const noop = () => {};

const MUSIC = [
  {
    title: 'Midnight City Lights',
    artist: 'Neon Dreams',
    album: 'Electric Nights',
    duration: '3:45',
  },
  {
    title: 'Coffee Shop Conversations',
    artist: 'The Morning Brew',
    album: 'Urban Stories',
    duration: '4:05',
  },
  { title: 'Digital Rain', artist: 'Cyber Symphony', album: 'Binary Beats', duration: '3:30' },
];

const PEOPLE = [
  { username: 'shadcn', email: 'shadcn@vercel.com' },
  { username: 'maxleiter', email: 'maxleiter@vercel.com' },
  { username: 'evilrabbit', email: 'evilrabbit@vercel.com' },
];

export function Playlist() {
  return (
    <Box minW={320} gap={16}>
      {MUSIC.map((song, index) => (
        <ListRow.Root key={song.title} label={song.title} onPress={noop}>
          <ListRow.Leading>
            <Box w={32} h={32}>
              <Img src={stillArt(index)} alt={song.title} radius="sm" fill />
            </Box>
          </ListRow.Leading>
          <ListRow.Label>
            {song.title} - <Text color="textDim">{song.album}</Text>
          </ListRow.Label>
          <ListRow.Hint>{song.artist}</ListRow.Hint>
          <ListRow.Trailing>
            <Text variant="meta" color="textDim">
              {song.duration}
            </Text>
          </ListRow.Trailing>
        </ListRow.Root>
      ))}
    </Box>
  );
}

export function People() {
  return (
    <Box minW={320}>
      <ListRow.Group>
        {PEOPLE.map((person) => (
          <ListRow.Root key={person.username} onPress={noop}>
            <ListRow.Leading>
              <Avatar name={person.username} size={32} circle />
            </ListRow.Leading>
            <ListRow.Label>{person.username}</ListRow.Label>
            <ListRow.Hint>{person.email}</ListRow.Hint>
            <ListRow.Trailing>
              <Icon name="plus" size={18} color="textMuted" />
            </ListRow.Trailing>
          </ListRow.Root>
        ))}
      </ListRow.Group>
    </Box>
  );
}

export function PeopleMenu() {
  return (
    <Menu.Root label="People" align="end" presentation="panel">
      <Menu.Trigger
        render={(bind) => (
          <Button variant="outline" label="Select" iconRight="chevron-down" {...bind} />
        )}
      />
      <Menu.Group>
        {PEOPLE.map((person) => (
          <Menu.Item key={person.username} label={person.username} onSelect={noop}>
            <Box row gap={10} align="center">
              <Avatar name={person.username} size={26} circle />
              <Box>
                <Text variant="label">{person.username}</Text>
                <Text variant="meta" color="textDim">
                  {person.email}
                </Text>
              </Box>
            </Box>
          </Menu.Item>
        ))}
      </Menu.Group>
    </Menu.Root>
  );
}
