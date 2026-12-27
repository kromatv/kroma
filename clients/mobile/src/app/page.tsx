import { SettingLine } from '@kromatv/module-sdk';
import { Box, EmptyState, ListRow, Select } from '@kromatv/ui/kit';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import holiday from '../../assets/images/kromies/holiday.webp';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import { useFilledPage, useUnderBar } from '#mobile/lib/bar-room.hook';

const GROWN = { flexGrow: 1 };

function useFill() {
  const { name = '' } = useLocalSearchParams<{ name?: string }>();
  const filled = useFilledPage();
  const after = !name.endsWith('avant');
  return { kind: name.split('-')[0], still: name.endsWith('fixe'), filled: after ? filled : GROWN };
}

function Empty() {
  const { still, filled } = useFill();
  return (
    <ScrollView
      {...useUnderBar()}
      {...(still ? { alwaysBounceVertical: false, contentInsetAdjustmentBehavior: 'always' as const } : null)}
      contentContainerStyle={[filled, { paddingBottom: 32 }]}
    >
      <Box style={{ paddingHorizontal: 16 }}>
        <ListRow.Group>
          <SettingLine
            label="Téléchargements automatiques"
            hint="Vos prochains épisodes et votre liste se téléchargent en Wi-Fi. Une fois vus, ils sont supprimés."
          >
            <Select.Root label="Téléchargements automatiques" value="0" onValueChange={() => undefined}>
              <Select.Trigger variant="plain" size="sm" />
              <Select.Item value="0" label="Désactivés" />
            </Select.Root>
          </SettingLine>
        </ListRow.Group>
      </Box>
      <EmptyState.Root layout="fill">
        <EmptyState.Media variant="plain">
          <Image source={holiday} style={{ width: 240, height: 240 }} />
        </EmptyState.Media>
        <EmptyState.Title>Aucun téléchargement</EmptyState.Title>
        <EmptyState.Hint>
          Le bouton de téléchargement d'un film ou d'un épisode le garde ici, pour le regarder hors ligne.
        </EmptyState.Hint>
      </EmptyState.Root>
    </ScrollView>
  );
}

function Tile({ label }: { label: string }) {
  return (
    <View style={{ height: 180, margin: 6, borderRadius: 12, backgroundColor: '#2b2b33', padding: 12 }}>
      <Text style={{ color: 'white' }}>{label}</Text>
    </View>
  );
}

function Grid({ count }: { count: number }) {
  const { filled } = useFill();
  return (
    <FlashList
      {...useUnderBar()}
      data={Array.from({ length: count }, (_, at) => `Titre ${at + 1}`)}
      numColumns={3}
      keyExtractor={(title) => title}
      renderItem={({ item }) => <Tile label={item} />}
      contentContainerStyle={{ ...filled, paddingBottom: 108 }}
    />
  );
}

export default function Page() {
  const { kind } = useFill();
  return (
    <Screen padded={false} scrolls>
      <PageHeader title="Téléchargements" />
      {kind === 'vide' ? <Empty /> : <Grid count={kind === 'grille' ? 3 : 30} />}
    </Screen>
  );
}
