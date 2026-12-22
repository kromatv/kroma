import { useT } from '@kromatv/ui';
import { Box, Button, classes, color, Icon, Row, styles, Text, useStyles } from '@kromatv/ui/kit';

const sDefinition = styles({
  dock: {
    position: 'sticky',
    bottom: 0,
    mt: 24,
    pt: 24,
    pb: 20,
    backgroundImage: `linear-gradient(to top, ${color('bg')} 0%, ${color('bg/90')} 60%, ${color('bg/0')} 100%)`,
  },
});

/** Where a page's save stands: nothing to say, in flight, done, or refused. */
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface SaveNews {
  dirty: boolean;
  status: SaveStatus;
  error: string | null;
  savedLabel: string;
}

interface SaveChoices {
  dirty: boolean;
  status: SaveStatus;
  canSave?: boolean;
  onCancel: () => void;
  onSave: () => void;
}

function Saved({ label }: Readonly<{ label: string }>) {
  return (
    <Row gap={8}>
      <Icon name="check" size={16} thickness={2.4} color="success" />
      <Text variant="meta" color="success">
        {label}
      </Text>
    </Row>
  );
}

function Unsaved() {
  const t = useT();
  return (
    <Row gap={10}>
      <Box w={7} h={7} radius="circle" bg="accent" />
      <Text variant="meta" color="textMuted">
        {t('common.unsaved')}
      </Text>
    </Row>
  );
}

function StatusLabel({ dirty, status, error, savedLabel }: Readonly<SaveNews>) {
  if (status === 'saved') {
    return <Saved label={savedLabel} />;
  }
  if (status === 'error') {
    return (
      <Text variant="meta" color="danger">
        {error}
      </Text>
    );
  }
  return dirty ? <Unsaved /> : null;
}

function SaveButtons({ dirty, status, canSave = dirty, onCancel, onSave }: Readonly<SaveChoices>) {
  const t = useT();
  const saving = status === 'saving';
  return (
    <Row shrink={0} gap={10}>
      <Button
        variant="glass"
        size="sm"
        label={t('common.cancel')}
        onPress={onCancel}
        disabled={!dirty || saving}
      />
      <Button
        size="sm"
        icon="device-floppy"
        label={saving ? t('common.saving') : t('common.save')}
        onPress={onSave}
        loading={saving}
        disabled={!canSave || saving}
      />
    </Row>
  );
}

/** The bar a page's Save lives in, held to the bottom of the window while the
 * page scrolls under it. It shows only while there is something to save or to
 * say about the last save. Plain CSS underneath: neither `position: sticky`
 * nor a gradient has a React Native spelling. */
export function SaveDock({ error, savedLabel, ...save }: Readonly<SaveNews & SaveChoices>) {
  const s = useStyles(sDefinition);
  const { dirty, status } = save;
  const shown = dirty || status !== 'idle';
  return (
    <div className={classes(s.dock)}>
      {shown ? (
        <Row
          between
          gap={16}
          radius="sm"
          border="borderStrong"
          bg="surface2"
          py={12}
          ps={20}
          pe={12}
        >
          <Row shrink={1} minW={0} gap={10}>
            <StatusLabel dirty={dirty} status={status} error={error} savedLabel={savedLabel} />
          </Row>
          <SaveButtons {...save} />
        </Row>
      ) : null}
    </div>
  );
}
