import type { NotificationTarget } from '@kromatv/client/notifications';
import { NOTIFICATION_CATEGORY_LABEL } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  ChoiceList,
  Divider,
  Field,
  Icon,
  Row,
  Select,
  Surface,
  Text,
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

function Composer({ bench }: Part) {
  const t = useT();
  const { draft, edit } = bench;
  return (
    <Surface elevated pad="none" radius="xl" px={22} py={20} gap={16} flex={1} minW={0}>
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
    </Surface>
  );
}

function Preview({ bench }: Part) {
  const t = useT();
  const { client } = useAdminHost();
  const { title, body, imageUrl } = bench.draft;
  return (
    <Box radius="xl" bg="surface2" p={10} ps={8}>
      <NotificationCard
        event="custom"
        src={imageUrl ? client.media.artwork.resolve(imageUrl) : null}
        unread
        title={title || t('admin.notifTitlePlaceholder')}
        titleTone={title ? 'text' : 'textDim'}
        body={body || t('admin.notifBodyPlaceholder')}
        bodyTone={body ? 'textMuted' : 'textDim'}
        time={t('format.justNow')}
      />
    </Box>
  );
}

function Recipients({ bench }: Part) {
  const t = useT();
  return (
    <Box gap={10}>
      <Text variant="meta" color="textDim">
        {t('admin.notifTestTarget')}
      </Text>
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
        <Row gap={10} align="flex-start" bg="accent/12" radius="sm" px={12} py={10}>
          <Icon name="alert-triangle" size={16} color="accent" />
          <Text variant="meta" color="accent" grow={1} shrink={1} minW={0}>
            {t('admin.notifTestEveryoneWarning')}
          </Text>
        </Row>
      ) : null}
    </Box>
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
    <Surface elevated pad="none" radius="xl" p={20} gap={16}>
      <Text variant="label">{t('admin.notifPreview')}</Text>
      <Preview bench={bench} />
      <Divider />
      <Recipients bench={bench} />
      <Button
        variant="primary"
        icon="send"
        block
        label={bench.busy ? t('common.loading') : t('admin.notifTestSend')}
        disabled={bench.busy || !bench.draft.title.trim()}
        onPress={bench.send}
      />
      <SendOutcome bench={bench} />
      <Text variant="meta" color="textDim">
        {t('admin.notifSendHint')}
      </Text>
    </Surface>
  );
}

/** Writes a notification and sends it: the composer, a preview drawn as
 *  recipients see it, who it goes to, and what the send reached. */
export function NotificationBench() {
  const bench = useNotificationSend();
  return (
    <Box
      row={{ base: false, lg: true }}
      align={{ base: 'stretch', lg: 'flex-start' }}
      gap={16}
      mt={24}
    >
      <Composer bench={bench} />
      <Box w={{ base: '100%', lg: 384 }} shrink={0}>
        <SendPanel bench={bench} />
      </Box>
    </Box>
  );
}
