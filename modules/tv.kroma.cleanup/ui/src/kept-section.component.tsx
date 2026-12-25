import { type ModuleTranslate, useT } from '@kromatv/module-sdk';
import { IconButton, ListRow, Section, Text } from '@kromatv/ui/kit';
import { type Keep, useKeeps, useStopKeeping } from './api.gen';
import { tagOf } from './title-text';
import { useRefresh } from './use-refresh.hook';

function partOf(t: ModuleTranslate, { episode, season }: Keep): string {
  if (typeof season !== 'number') {
    return '';
  }
  return typeof episode === 'number'
    ? tagOf({ season, episode })
    : t('content.season', { number: season });
}

/** What an admin marked to keep, and the way to take a mark off. */
export function KeptSection() {
  const t = useT();
  const keeps = useKeeps();
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('cleanup.kept')}</Section.Title>
      </Section.Header>
      {keeps.length > 0 ? (
        <ListRow.Group>
          {keeps.map((keep) => (
            <KeptRow key={keep.key} keep={keep} />
          ))}
        </ListRow.Group>
      ) : (
        <Text variant="meta" color="textDim">
          {t('cleanup.keptNone')}
        </Text>
      )}
    </Section.Root>
  );
}

function KeptRow({ keep }: Readonly<{ keep: Keep }>) {
  const t = useT();
  const stop = useStopKeeping();
  const refresh = useRefresh();
  const part = partOf(t, keep);
  const release = async () => {
    await stop.run({ key: keep.key });
    await refresh();
  };
  return (
    <ListRow.Root>
      <ListRow.Label>{keep.title}</ListRow.Label>
      {part ? <ListRow.Hint>{part}</ListRow.Hint> : null}
      <ListRow.Trailing>
        <IconButton
          icon="x"
          variant="ghost"
          diameter={40}
          label={t('cleanup.stopKeeping', { title: [keep.title, part].filter(Boolean).join(' ') })}
          disabled={stop.busy}
          onPress={() => void release()}
        />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}
