import type { NotificationTarget } from '@kromatv/client/notifications';
import { NOTIFICATION_CATEGORY_LABEL } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  ActionRow,
  Box,
  type BoxProps,
  Button,
  Callout,
  ChoiceList,
  Field,
  Row,
  Section,
  Select,
  Surface,
  Text,
  useBreakpoint,
  styles,
} from '@kromatv/ui/kit';
import { NotificationCard } from '#admin/features/notifications/notification-card.component';
import { NotificationImageField } from '#admin/features/notifications/notification-image-field.component';
import {
  type NotificationSend,
  useNotificationSend,
} from '#admin/features/notifications/notification-send.hook';

const TARGETS: readonly { value: NotificationTarget; label: MessageKey; hint: MessageKey }[] = [
  { value: 'me', label: 'admin.notifTargetMe', hint: 'admin.notifTargetMeHint' },
  { value: 'admins', label: 'admin.notifTargetAdmins', hint: 'admin.notifTargetAdminsHint' },
  { value: 'everyone', label: 'admin.notifTargetEveryone', hint: 'admin.notifTargetEveryoneHint' },
];

const CATEGORIES = Object.entries(NOTIFICATION_CATEGORY_LABEL);

type Part = Readonly<{ bench: NotificationSend }>;

function CategoryAndLink({ bench }: Part) {
  const t = useT();
  const { draft, edit, sort } = bench;
  return (
    <Row wrap gap={16}>
      <Field.Root label={t('admin.notifFieldCategory')} flex={1} minW={200}>
        <Select.Root
          label={t('admin.notifFieldCategory')}
          value={draft.category}
          onValueChange={sort}
        >
          <Select.Trigger block />
          {CATEGORIES.map(([category, label]) => (
            <Select.Item key={category} value={category} label={t(label)} />
          ))}
        </Select.Root>
      </Field.Root>
      <Field.Root label={t('admin.notifFieldLink')} flex={1} minW={200}>
        <Field.Input
          icon="link"
          value={draft.link}
          onValueChange={(link) => edit({ link })}
          placeholder="/movies/…"
        />
      </Field.Root>
    </Row>
  );
}

function BenchPanel({ children, ...room }: Readonly<BoxProps>) {
  if (useBreakpoint() === 'base') {
    return <Box gap={16}>{children}</Box>;
  }
  return (
    <Surface elevated pad="none" radius="xl" gap={16} {...room}>
      {children}
    </Surface>
  );
}

function Composer({ bench }: Part) {
  const t = useT();
  const { draft, edit } = bench;
  return (
    <BenchPanel px={22} py={20} flex={1} minW={0}>
      <Field.Root label={t('admin.notifFieldTitle')}>
        <Field.Input
          icon="tag"
          value={draft.title}
          onValueChange={(title) => edit({ title })}
          placeholder={t('admin.notifTitlePlaceholder')}
        />
      </Field.Root>
      <Field.Root label={t('admin.notifFieldBody')}>
        <Field.Textarea
          rows={3}
          value={draft.body}
          onValueChange={(body) => edit({ body })}
          placeholder={t('admin.notifBodyPlaceholder')}
        />
      </Field.Root>
      <CategoryAndLink bench={bench} />
      <NotificationImageField value={draft.imageUrl} onChange={(imageUrl) => edit({ imageUrl })} />
    </BenchPanel>
  );
}

function Preview({ bench }: Part) {
  const t = useT();
  const { client } = useAdminHost();
  const { title, body, imageUrl } = bench.draft;
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('admin.notifPreview')}</Section.Title>
      </Section.Header>
      <Box radius="xl" bg="surface2" p={16}>
        <NotificationCard
          event="custom"
          src={imageUrl ? client.media.artwork.resolve(imageUrl) : null}
          unread
          news={title || t('admin.notifTitlePlaceholder')}
          newsTone={title ? 'text' : 'textDim'}
          detail={body || t('admin.notifBodyPlaceholder')}
          detailTone={body ? 'textMuted' : 'textDim'}
          about={t('format.justNow')}
        />
      </Box>
    </Section.Root>
  );
}

function Recipients({ bench }: Part) {
  const t = useT();
  return (
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('admin.notifTestTarget')}</Section.Title>
      </Section.Header>
      <ChoiceList.Root
        label={t('admin.notifTestTarget')}
        value={bench.target}
        onValueChange={bench.aim}
      >
        {TARGETS.map((option) => (
          <ChoiceList.Item key={option.value} value={option.value}>
            <ChoiceList.Label>{t(option.label)}</ChoiceList.Label>
            <ChoiceList.Hint>{t(option.hint)}</ChoiceList.Hint>
          </ChoiceList.Item>
        ))}
      </ChoiceList.Root>
      {bench.target === 'everyone' ? (
        <Callout.Root tone="accent" icon="alert-triangle">
          <Callout.Title>{t('admin.notifTestEveryoneWarning')}</Callout.Title>
        </Callout.Root>
      ) : null}
    </Section.Root>
  );
}

function SendOutcome({ bench }: Part) {
  const t = useT();
  const { sent, error } = bench;
  if (error) {
    return (
      <Text variant="meta" color="danger" textAlign="center">
        {error}
      </Text>
    );
  }
  if (sent === null) {
    return null;
  }
  return (
    <Text variant="meta" color={sent > 0 ? 'success' : 'textDim'} textAlign="center">
      {sent > 0 ? t('admin.notifTestSent', { n: sent }) : t('admin.notifTestMuted')}
    </Text>
  );
}

function SendPanel({ bench }: Part) {
  const t = useT();
  return (
    <BenchPanel p={20}>
      <Preview bench={bench} />
      <Recipients bench={bench} />
      <ActionRow>
        <Button
          icon="send"
          label={t('admin.notifTestSend')}
          loading={bench.busy}
          disabled={!bench.draft.title.trim()}
          onPress={bench.send}
        />
      </ActionRow>
      <SendOutcome bench={bench} />
      <Text variant="meta" color="textDim">
        {t('admin.notifSendHint')}
      </Text>
    </BenchPanel>
  );
}

const s = styles({
  bench: { align: 'stretch', gap: 16, mt: 24, '@lg': { row: true, align: 'flex-start' } },
  send: { w: '100%', shrink: 0, '@lg': { w: 384 } },
});

/** Writes a notification and sends it: the composer, a preview drawn as
 *  recipients see it, who it goes to, and what the send reached. */
export function NotificationBench() {
  const bench = useNotificationSend();
  return (
    <Box style={s.bench}>
      <Composer bench={bench} />
      <Box style={s.send}>
        <SendPanel bench={bench} />
      </Box>
    </Box>
  );
}
