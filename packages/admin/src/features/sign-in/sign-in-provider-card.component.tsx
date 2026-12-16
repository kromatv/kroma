import { resolveImageUrl } from '@kromatv/core';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  Button,
  Divider,
  Focusable,
  Icon,
  Row,
  Surface,
  Switch,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { ProviderMark } from '#admin/features/sign-in/provider-mark.component';
import type { SignInDraft, SignInState } from '#admin/features/sign-in/sign-in-draft.hook';
import type { ProviderForm } from '#admin/shared/sign-in/sign-in-form';
import { MoveButtons, type Place } from '#admin/shared/sign-in/sign-in-methods.component';
import { markOf, presetOf } from '#admin/shared/sign-in/sign-in-presets';
import { AccessFields } from '#admin/features/sign-in/sign-in-provider-access.component';
import { ButtonFields } from '#admin/features/sign-in/sign-in-provider-button.component';
import { ConnectionFields } from '#admin/features/sign-in/sign-in-provider-connection.component';
import { TestFields } from '#admin/features/sign-in/sign-in-provider-test.component';

const sDefinition = styles({
  header: { row: true, align: 'center', gap: 12, px: 20, py: 16 },
});

interface CardProps {
  provider: ProviderForm;
  state: SignInState;
  draft: SignInDraft;
}

const AUTHORITY = /^[a-z][\w+.-]*:\/\/([^/?#]+)/i;

function hostOf(issuer: string): string {
  return AUTHORITY.exec(issuer)?.[1] ?? issuer;
}

function StatusBadge({ provider: p }: Readonly<{ provider: ProviderForm }>) {
  const t = useT();
  if (!p.enabled) {
    return <Badge tone="neutral">{t('admin.signInOff')}</Badge>;
  }
  if (p.live) {
    return <Badge tone="success">{t('admin.signInLive')}</Badge>;
  }
  return <Badge tone="warning">{t('admin.signInNotTested')}</Badge>;
}

function CardTitle({ provider: p, name }: Readonly<{ provider: ProviderForm; name: string }>) {
  const t = useT();
  return (
    <Box grow={1} shrink={1} minW={0}>
      <Row wrap gap={8}>
        <Text variant="label">{name}</Text>
        <StatusBadge provider={p} />
        {p.fromEnv ? <Badge tone="neutral">{t('admin.signInFromEnv')}</Badge> : null}
      </Row>
      <Text variant="meta" color="textDim" lines={2} mt={2}>
        {p.issuer ? hostOf(p.issuer) : t('admin.signInNoAddress')}
      </Text>
    </Box>
  );
}

interface CardToggleProps {
  provider: ProviderForm;
  name: string;
  mark: string | null;
  draft: SignInDraft;
}

function CardToggle({ provider: p, name, mark, draft }: Readonly<CardToggleProps>) {
  const s = useStyles(sDefinition);
  const expanded = draft.expandedKey === p.key;
  return (
    <Focusable
      style={s.header}
      label={name}
      expanded={expanded}
      onPress={() => draft.toggle(p.key)}
    >
      <Box center w={38} h={38} shrink={0}>
        <ProviderMark icon={p.icon} image={mark} size={30} />
      </Box>
      <CardTitle provider={p} name={name} />
      <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color="textDim" />
    </Focusable>
  );
}

function CardHeader({ provider: p, state, draft, place }: Readonly<CardProps & { place: Place }>) {
  const t = useT();
  const { apiBase } = useAdminHost();
  const name = p.label || t('admin.signInUntitled');
  const mark = resolveImageUrl(apiBase, markOf(state.catalog, p.preset));
  return (
    <Row gap={12} pe={20}>
      <Box grow={1} shrink={1} minW={0}>
        <CardToggle provider={p} name={name} mark={mark} draft={draft} />
      </Box>
      <MoveButtons name={name} {...place} />
      <Switch
        checked={p.enabled}
        onCheckedChange={(enabled) => draft.setEnabled(p.key, enabled)}
        label={t('admin.signInShow', { name })}
      />
    </Row>
  );
}

function RemoveProvider({
  provider: p,
  draft,
}: Readonly<{ provider: ProviderForm; draft: SignInDraft }>) {
  const t = useT();
  if (p.fromEnv) {
    return null;
  }
  return (
    <Row justify="flex-end">
      <Button
        variant="dangerGhost"
        size="sm"
        icon="trash"
        label={t('admin.signInRemove')}
        onPress={() => draft.remove(p.key)}
      />
    </Row>
  );
}

function CardBody({ provider: p, state, draft }: Readonly<CardProps>) {
  const set = (patch: Partial<ProviderForm>) => draft.patch(p.key, patch);
  const preset = presetOf(state.catalog, p.preset);
  return (
    <Box p={20} gap={24}>
      <Box>
        <ButtonFields provider={p} catalog={state.catalog} set={set} />
      </Box>
      <Box>
        <ConnectionFields
          provider={p}
          preset={preset}
          redirectUris={state.redirectUris}
          set={set}
        />
      </Box>
      <TestFields provider={p} draft={draft} />
      <Box>
        <AccessFields provider={p} set={set} />
      </Box>
      <RemoveProvider provider={p} draft={draft} />
    </Box>
  );
}

/** One provider as an expandable card. The row says who it is, whether people
 * can use it, where it sits and whether it is on, like a built-in method's.
 * Opened, it holds everything an admin sets about it, in the order they need
 * it: the button, the connection, the test, then who gets in. */
export function ProviderCard({ place, ...card }: Readonly<CardProps & { place: Place }>) {
  const open = card.draft.expandedKey === card.provider.key;
  return (
    <Surface members elevated radius="xl" border="border">
      <CardHeader {...card} place={place} />
      {open ? (
        <>
          <Divider />
          <CardBody {...card} />
        </>
      ) : null}
    </Surface>
  );
}
