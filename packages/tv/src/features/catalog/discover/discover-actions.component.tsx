import { hasPermission } from '@kromatv/client/accounts';
import { type DiscoverEntry, tmdbKindOf } from '@kromatv/client/discovery';
import { useAskForTitle } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import { Button, FocusRegion, styles, toast, useStyles } from '@kromatv/ui/kit';
import { useEffect } from 'react';
import { TrailerButton } from '#tv/features/catalog/detail/trailer-button.component';
import { useClient } from '#tv/shared/navigation/router';
import { useAuth } from '#tv/shared/providers/auth';

function AskButton({ entry }: Readonly<{ entry: DiscoverEntry }>) {
  const t = useT();
  const client = useClient();
  const { status, asking, failed, ask } = useAskForTitle(client, entry);

  useEffect(() => {
    if (failed) {
      toast({ message: t('discover.requestFailed') });
    }
  }, [failed, t]);

  return (
    <Button
      variant="outline"
      size="lg"
      autoFocus
      icon="download"
      loading={asking}
      disabled={status !== null}
      label={status ? t('requests.newRequestExisting') : t('discover.request')}
      onPress={ask}
    />
  );
}

interface DiscoverActionsProps {
  entry: DiscoverEntry;
  asked: DiscoverEntry;
}

/** What a title the server has not got offers: to ask for it, for a viewer who
 * may, and to watch its trailer. The first one there takes the focus. `asked`
 * is the entry as last read, with the request this account made of it. */
export function DiscoverActions({ entry, asked }: Readonly<DiscoverActionsProps>) {
  const s = useStyles(sDefinition);
  const { user } = useAuth();
  const canAsk = user != null && hasPermission(user, 'requests.create');
  return (
    <FocusRegion style={s.row}>
      {canAsk ? <AskButton entry={asked} /> : null}
      <TrailerButton
        kind={tmdbKindOf(entry.kind)}
        tmdbId={entry.tmdbId}
        title={entry.title}
        autoFocus={!canAsk}
      />
    </FocusRegion>
  );
}

const sDefinition = styles({
  row: { row: true, align: 'center', gap: 16 },
});
