import { Box, Icon, Img, ListRow, Text } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';

export function LabPage({ seed, name }: Readonly<{ seed: string; name: string }>) {
  return (
    <ScrollView contentInsetAdjustmentBehavior="never">
      <Box h={430}>
        <Img src={`https://picsum.photos/seed/${seed}/900/900`} fill />
      </Box>
      <Box px={18} pt={16} gap={14}>
        <Text variant="h1">{name}</Text>
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <Box key={row} row gap={14} h={92}>
            <Box w={150} radius={12} overflow="hidden">
              <Img src={`https://picsum.photos/seed/${seed}${row}/300/180`} fill />
            </Box>
            <Box flex={1} gap={6}>
              <Text variant="title">{`Episode ${row + 1}`}</Text>
              <Text color="textMuted">A short line about it, over two lines of text here.</Text>
            </Box>
          </Box>
        ))}
      </Box>
    </ScrollView>
  );
}

export function SheetRows({ bare = false }: Readonly<{ bare?: boolean }>) {
  return (
    <Box px={bare ? 0 : 18} pt={bare ? 0 : 26} pb={bare ? 0 : 34} gap={6}>
      {bare ? null : <Text variant="title">More</Text>}
      {(['download', 'bell', 'user', 'search', 'home'] as const).map((icon) => (
        <Box key={icon} row gap={14} h={52} style={{ alignItems: 'center' }}>
          <Icon name={icon} size={22} />
          <Text>{`Choice ${icon}`}</Text>
        </Box>
      ))}
    </Box>
  );
}
