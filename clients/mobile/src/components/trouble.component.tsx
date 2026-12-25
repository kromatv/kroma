import { Box, Button, EmptyState, type IconName, styles } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { KromiePicture, type KromieName } from '#mobile/components/kromie-picture.component';
import { useT } from '#mobile/lib/i18n';

type TroubleMark = { icon: IconName; kromie?: never } | { kromie: KromieName; icon?: never };

/** What went wrong, and what the reader can do about it. */
export type TroubleProps = TroubleMark & {
  title: string;
  hint?: string;
  /** The raw cause, which the reader can select. */
  detail?: string;
  /** The way on. Without one, asking again is. */
  action?: { icon: IconName; label: string; onPress(): void };
  onRetry?(): void;
};

function Mark({ icon, kromie }: Readonly<TroubleMark>) {
  return kromie ? (
    <EmptyState.Media variant="plain">
      <KromiePicture name={kromie} />
    </EmptyState.Media>
  ) : (
    <EmptyState.Media name={icon} />
  );
}

function WaysOn({ action, onRetry }: Readonly<Pick<TroubleProps, 'action' | 'onRetry'>>) {
  const t = useT();
  if (!action && !onRetry) {
    return null;
  }
  return (
    <EmptyState.Actions>
      {action ? <Button {...action} /> : null}
      {onRetry ? (
        <Button
          variant={action ? 'glass' : 'primary'}
          icon="refresh"
          label={t('error.retry')}
          onPress={onRetry}
        />
      ) : null}
    </EmptyState.Actions>
  );
}

function Words({ title, hint, detail, action, onRetry, ...mark }: Readonly<TroubleProps>) {
  return (
    <>
      <Mark {...mark} />
      <EmptyState.Title>{title}</EmptyState.Title>
      {hint ? <EmptyState.Hint>{hint}</EmptyState.Hint> : null}
      {detail ? <EmptyState.Detail selectable>{detail}</EmptyState.Detail> : null}
      <WaysOn action={action} onRetry={onRetry} />
    </>
  );
}

/** What went wrong with a part of a page, in place of that part. */
export function Trouble(props: Readonly<TroubleProps>) {
  return (
    <Box accessibilityRole="alert">
      <EmptyState.Root>
        <Words {...props} />
      </EmptyState.Root>
    </Box>
  );
}

/** What went wrong with a whole page, in place of the page. It scrolls when a
 *  large text or a phone on its side leaves it no room. */
export function TroublePage(props: Readonly<TroubleProps>) {
  return (
    <ScrollView
      accessibilityRole="alert"
      alwaysBounceVertical={false}
      style={s.page}
      contentContainerStyle={s.content}
    >
      <EmptyState.Root layout="fill">
        <Words {...props} />
      </EmptyState.Root>
    </ScrollView>
  );
}

const s = styles({ page: { flex: true }, content: { flexGrow: 1 } });
