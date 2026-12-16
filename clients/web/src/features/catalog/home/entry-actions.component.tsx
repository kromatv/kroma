import type { SubjectId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Button, IconButton, Row } from '@kromatv/ui/kit';
import { entryId, type HomeEntry } from '#web/features/catalog/home/entries';
import { entryLink } from '#web/features/catalog/home/entry-link';
import { useMyList } from '#web/shared/lib/providers/mylist';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

function SaveButton({ id }: Readonly<{ id: SubjectId }>) {
  const t = useT();
  const { inList, toggle } = useMyList();
  const saved = inList(id);

  return (
    <IconButton
      variant="glass"
      icon={saved ? 'bookmark-filled' : 'bookmark'}
      label={t(saved ? 'content.removeFromList' : 'content.addToList')}
      pressed={saved}
      active={saved}
      onPress={() => toggle(id)}
    />
  );
}

/** The ways into a title the home puts large: play a film, open its page, and
 * keep it in My List. */
export function EntryActions({ entry }: Readonly<{ entry: HomeEntry }>) {
  const t = useT();

  return (
    <Row wrap gap={12}>
      {entry.type === 'movie' ? (
        <Button icon="player-play-filled" label={t('content.play')} asChild>
          <RouteLink to="/watch/$id" params={{ id: entry.item.id }} />
        </Button>
      ) : null}
      <Button
        variant={entry.type === 'movie' ? 'glass' : undefined}
        icon="info-circle"
        label={t('content.moreInfo')}
        asChild
      >
        {entryLink(entry)}
      </Button>
      <SaveButton id={entryId(entry)} />
    </Row>
  );
}
