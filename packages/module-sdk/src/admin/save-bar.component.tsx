import { useT } from '@kromatv/ui';
import { ActionRow, Box, Button, styles, Text } from '@kromatv/ui/kit';

interface SaveBarProps {
  /** Whether the form holds something the server does not: off, there is
   *  nothing to press. */
  changed: boolean;
  busy: boolean;
  /** The last save went through and nothing moved since. */
  saved?: boolean;
  /** Why the last save failed, in the reader's words. */
  error?: string | null;
  onSave: () => void;
  /** Puts back what the server holds. Without it the form has no Cancel. */
  onCancel?: () => void;
}

type Said = Pick<SaveBarProps, 'changed' | 'saved' | 'error'>;

function SaveNote({ changed, saved, error }: Readonly<Said>) {
  const t = useT();
  if (error) {
    return (
      <Text variant="meta" color="danger">
        {error}
      </Text>
    );
  }
  const quiet = changed ? t('common.unsaved') : null;
  return (
    <Text variant="meta" color={saved ? 'success' : 'textMuted'}>
      {saved ? t('common.saved') : quiet}
    </Text>
  );
}

/** What ends a form that is saved rather than applied as it changes: how it
 *  stands with the server, then Cancel and Save. One on a page, at the end of
 *  what it saves. */
export function SaveBar({ onSave, onCancel, busy, ...said }: Readonly<SaveBarProps>) {
  const t = useT();
  const idle = busy || !said.changed;
  return (
    <Box gap={12} mt={24}>
      <Box accessibilityLiveRegion="polite" style={s.note}>
        <SaveNote {...said} />
      </Box>
      <ActionRow>
        {onCancel ? (
          <Button variant="ghost" label={t('common.cancel')} onPress={onCancel} disabled={idle} />
        ) : null}
        <Button label={t('common.save')} onPress={onSave} loading={busy} disabled={idle} />
      </ActionRow>
    </Box>
  );
}

const s = styles({ note: { align: 'center', '@md': { align: 'flex-end' } } });
