import { Box, ListRow, PageHeader, Section, Text } from '@kromatv/ui/kit';
import { Stack, useLocalSearchParams, type NativeStackNavigationOptions } from 'expo-router';
import { RefreshControl } from 'react-native';
import { TitledPage } from '#mobile/components/titled-page.component';

type Items = NonNullable<NativeStackNavigationOptions['unstable_headerRightItems']>;
const press = () => {};
const plus = { type: 'button', label: '', accessibilityLabel: 'Ajouter', icon: { type: 'sfSymbol', name: 'plus' }, onPress: press } as const;
const check = { ...plus, icon: { type: 'sfSymbol', name: 'arrow.clockwise' } } as const;
const ITEMS: Record<string, Items | undefined> = {
  none: undefined,
  plain: () => [plus],
  prominent: () => [{ ...plus, variant: 'prominent', tintColor: '#F5B642' }],
  two: () => [check, { ...plus, variant: 'prominent', tintColor: '#F5B642' }],
  pair: () => [check, { ...check, icon: { type: 'sfSymbol', name: 'power' } }],
};

export default function LabScreen() {
  const { refresh = '0', edge = 'hard', items = 'none' } = useLocalSearchParams<Record<string, string>>();
  const top = edge as 'hard';
  return (
    <>
      <TitledPage
        title="bar"
        contentContainerStyle={{ padding: 16, gap: 28 }}
        refreshControl={refresh === '1' ? <RefreshControl refreshing={false} onRefresh={press} /> : undefined}
      >
        <PageHeader.Root>
          <PageHeader.Title>Serveur</PageHeader.Title>
          <PageHeader.Subtitle>{`${edge} · refresh ${refresh}`}</PageHeader.Subtitle>
        </PageHeader.Root>
        {['Gestion', 'Médias', 'Acquisition', 'Système'].map((name) => (
          <Section.Root key={name}>
            <Section.Title>{name}</Section.Title>
            <ListRow.Group>
              {['Utilisateurs', 'Historique de lecture', 'Signalements', 'Transcodage'].map((row) => (
                <ListRow.Root key={row} onPress={press}>
                  <Text variant="body">{row}</Text>
                </ListRow.Root>
              ))}
            </ListRow.Group>
          </Section.Root>
        ))}
        <Box h={300} />
      </TitledPage>
      <Stack.Screen
        options={{
          scrollEdgeEffects: { top, bottom: 'automatic', left: 'automatic', right: 'automatic' },
          unstable_headerRightItems: ITEMS[items],
        }}
      />
    </>
  );
}
