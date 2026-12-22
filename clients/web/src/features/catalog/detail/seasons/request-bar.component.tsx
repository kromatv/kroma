import { useT } from '@kromatv/ui';
import {
  Button,
  classes,
  IconButton,
  Row,
  Surface,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import type { TitleRequestState } from '#web/features/catalog/detail/use-title-request.hook';
import { page } from '#web/shared/ui';

const sDefinition = styles({
  sticky: { position: 'sticky', bottom: 16, zIndex: 3, mt: 20 },
});

function PickedEpisodes({ request }: Readonly<{ request: TitleRequestState }>) {
  const t = useT();
  const count = request.selected.size;
  return (
    <Row wrap between gap={12}>
      <Text variant="meta">{t('requests.selectedEpisodes', { count })}</Text>
      <Row wrap gap={8}>
        <Button
          size="sm"
          icon="plus"
          label={t('requests.askForSelected', { count })}
          onPress={request.requestSelected}
          loading={request.busy}
        />
        <IconButton
          variant="ghost"
          control="sm"
          icon="x"
          label={t('common.clear')}
          onPress={request.clearSelection}
        />
      </Row>
    </Row>
  );
}

/** Follows the list while episodes are picked, to ask for them all at once. */
export function RequestBar({ request }: Readonly<{ request: TitleRequestState }>) {
  const pageScoped = useStyles(page);
  const s = useStyles(sDefinition);
  if (!request.view.canRequest || request.selected.size === 0) {
    return null;
  }
  return (
    <div className={classes(s.sticky, pageScoped.gutter)}>
      <Surface elevated radius="xl" pad="md">
        <PickedEpisodes request={request} />
      </Surface>
    </div>
  );
}
