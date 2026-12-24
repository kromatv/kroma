import { Box, ListRow, PageHeader, Section, Text, useInPageBar } from '@kromatv/ui/kit';
import { useLocalSearchParams } from 'expo-router';
import { RefreshControl } from 'react-native';
import { TitledPage } from '#mobile/components/titled-page.component';

const press = () => {};

function More() {
  useInPageBar({
    icon: 'dots',
    label: "Plus d'actions",
    menu: [
      { label: 'Ajouter un profil enfant', icon: 'mood-kid', onPress: press },
      { label: 'Choisir', icon: 'checkbox', onPress: press },
      { label: 'Importer', icon: 'upload', disabled: true, onPress: press },
    ],
  });
  return null;
}

function Items({ items }: { items: string }) {
  if (items === 'one') return <PageHeader.Action icon="plus" label="Ajouter" onPress={press} />;
  if (items === 'pair') return (<><PageHeader.Action icon="refresh" label="Chercher" onPress={press} /><PageHeader.Action icon="power" label="Redémarrer" onPress={press} /></>);
  if (items === 'menu') return (<><More /><PageHeader.Action icon="plus" label="Ajouter" onPress={press} /></>);
  if (items === 'busy') return (<><PageHeader.Action icon="refresh" label="Chercher" loading onPress={press} /><PageHeader.Action icon="power" label="Redémarrer" disabled onPress={press} /></>);
  return null;
}

export default function LabScreen() {
  const { at = 'bar', edge = 'hard', items = 'none', name = 'Serveur', probe = '' } = useLocalSearchParams<Record<string, string>>();
  const has = (word: string) => probe.split(',').includes(word);
  return (
    <>
      <TitledPage
        title={at as 'bar'}
        contentContainerStyle={{ padding: 16, gap: 28, ...(has('never') ? { paddingTop: 132 } : null) }}
        {...(has('never') ? { contentInsetAdjustmentBehavior: 'never' as const } : null)}
        {...(has('norefresh') ? null : { refreshControl: <RefreshControl refreshing={false} onRefresh={press} /> })}
      >
        <PageHeader.Root>
          <PageHeader.Title>{name}</PageHeader.Title>
          <PageHeader.Subtitle>{`${edge} · ${at} · ${probe}`}</PageHeader.Subtitle>
          <PageHeader.Actions><Items items={items} /></PageHeader.Actions>
        </PageHeader.Root>
        {['Gestion', 'Médias', 'Acquisition', 'Système'].map((section) => (
          <Section.Root key={section}>
            <Section.Title>{section}</Section.Title>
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
    </>
  );
}
