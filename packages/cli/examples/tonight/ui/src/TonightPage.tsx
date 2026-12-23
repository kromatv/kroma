import { useT } from '@kromatv/sdk';
import {
  Button,
  EmptyState,
  ListRow,
  PageHeader,
} from '@kromatv/ui/kit';
import { useList, usePickNow, useRemove } from './api.gen';

export default function TonightPage() {
  const t = useT();
  const films = useList();
  const pick = usePickNow();
  const remove = useRemove();

  return (
    <>
      <PageHeader.Root mb={24}>
        <PageHeader.Title>{t('page.title')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('page.lead')}</PageHeader.Subtitle>
        <PageHeader.Actions>
          <Button
            label={t('page.pick')}
            onPress={() => void pick.run()}
            disabled={pick.busy}
          />
        </PageHeader.Actions>
      </PageHeader.Root>
      {films.length === 0 ? (
        <EmptyState.Root icon="moon">
          <EmptyState.Title>{t('page.empty')}</EmptyState.Title>
        </EmptyState.Root>
      ) : (
        <ListRow.Group>
          {films.map((film) => (
            <ListRow.Root key={film.itemId} chevron={false}>
              <ListRow.Label>{film.title}</ListRow.Label>
              <ListRow.Hint>
                {t('page.keptBy', { name: film.keptBy })}
              </ListRow.Hint>
              <ListRow.Trailing>
                <Button
                  label={t('page.remove')}
                  variant="ghost"
                  onPress={() => void remove.run({ item: film.itemId })}
                />
              </ListRow.Trailing>
            </ListRow.Root>
          ))}
        </ListRow.Group>
      )}
    </>
  );
}
