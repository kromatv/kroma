import { intlLocale } from '@kromatv/i18n';
import { hasPermission, type Invite, type Permission } from '@kromatv/client/accounts';
import { PERMISSIONS } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  Button,
  ChoiceList,
  Divider,
  EmptyState,
  Field,
  IconWell,
  InputGroup,
  PageHeader,
  Row,
  Section,
  SegmentGroup,
  Surface,
  Text,
  useConfirm,
} from '@kromatv/ui/kit';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useLater } from '#web/shared/lib/use-later.hook';
import { PageFrame } from '#web/shared/ui';

const EXPIRY_DAYS = ['1', '7', '30'] as const;
type ExpiryDays = (typeof EXPIRY_DAYS)[number];

const DAY_MS = 86_400_000;
const COPIED_MS = 1500;

function joinUrl(token: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/join?invite=${token}`;
}

function useCopied(): [boolean, (text: string) => Promise<void>] {
  const [copied, setCopied] = useState(false);
  const later = useLater();
  const copy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        later(() => setCopied(false), COPIED_MS);
      } catch {
        /* clipboard unavailable (insecure context) or blocked */
      }
    },
    [later],
  );
  return [copied, copy];
}

export function InvitePage() {
  const t = useT();
  const { user, client } = useAuth();
  const allowed = user ? hasPermission(user, 'users.manage') : false;
  const [picked, setPicked] = useState<Permission[]>(['playback']);
  const [expiry, setExpiry] = useState<ExpiryDays>('7');
  const [created, setCreated] = useState<{ link: string; expiresAt: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Invite[] | null>(null);

  const refresh = useCallback(() => {
    if (!allowed) {
      return;
    }
    client.accounts
      .invites()
      .then(setPending)
      .catch(() => undefined);
  }, [allowed, client]);
  useEffect(refresh, [refresh]);

  if (!allowed) {
    return (
      <PageFrame>
        <EmptyState.Root icon="lock">
          <EmptyState.Title>{t('admin.noUsersPermission')}</EmptyState.Title>
        </EmptyState.Root>
      </PageFrame>
    );
  }

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const res = await client.accounts.createInvite({
        permissions: picked,
        expiresInDays: Number(expiry),
      });
      setCreated({ link: res.url ?? joinUrl(res.token), expiresAt: res.expiresAt });
      refresh();
    } catch (e) {
      setCreated(null);
      setError(e instanceof Error ? e.message : t('error.serverBody'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageFrame>
      <PageHeader.Root>
        <PageHeader.Title>{t('nav.inviteUser')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.inviteIntro')}</PageHeader.Subtitle>
      </PageHeader.Root>

      <Box mt={24}>
        <Surface elevated pad="none" px={22} py={20} gap={18} minW={0}>
          <Box gap={10}>
            <Text variant="label">{t('admin.permissions')}</Text>
            <ChoiceList.Root
              mode="multiple"
              label={t('admin.permissions')}
              value={picked}
              onValueChange={(next) => setPicked(next as Permission[])}
            >
              {PERMISSIONS.map((p) => (
                <ChoiceList.Item key={p.key} value={p.key}>
                  <ChoiceList.Label>{t(p.labelKey)}</ChoiceList.Label>
                  <ChoiceList.Hint>{t(p.hintKey)}</ChoiceList.Hint>
                </ChoiceList.Item>
              ))}
            </ChoiceList.Root>
          </Box>

          <Divider />

          <Field.Root label={t('admin.inviteExpiry')}>
            <SegmentGroup.Root
              label={t('admin.inviteExpiry')}
              value={expiry}
              onValueChange={setExpiry}
            >
              {EXPIRY_DAYS.map((days) => (
                <SegmentGroup.Item key={days} value={days}>
                  <SegmentGroup.Label>
                    {t('admin.inviteExpiryDays', { count: Number(days) })}
                  </SegmentGroup.Label>
                </SegmentGroup.Item>
              ))}
            </SegmentGroup.Root>
            <Field.Hint>{t('admin.inviteExpiryHint')}</Field.Hint>
          </Field.Root>

          <Row gap={12} align="center" wrap>
            <Button
              icon="link"
              label={busy ? t('common.creating') : t('admin.createInviteLink')}
              loading={busy}
              disabled={picked.length === 0}
              onPress={() => void create()}
            />
            {error ? (
              <Text variant="meta" color="danger">
                {error}
              </Text>
            ) : null}
          </Row>
          {created ? (
            <>
              <Divider />
              <Box gap={14}>
                <Text variant="label">{t('admin.inviteLink')}</Text>
                <CreatedLink link={created.link} expiresAt={created.expiresAt} />
              </Box>
            </>
          ) : null}
        </Surface>
      </Box>

      {pending ? (
        <Section.Root mt={28}>
          <Section.Header>
            <Section.Title>{t('admin.pendingInvites')}</Section.Title>
          </Section.Header>
          {pending.length === 0 ? (
            <EmptyState.Root icon="mail">
              <EmptyState.Title>{t('admin.invitesEmpty')}</EmptyState.Title>
              <EmptyState.Hint>{t('admin.invitesEmptyHint')}</EmptyState.Hint>
            </EmptyState.Root>
          ) : (
            pending.map((inv) => <PendingInviteRow key={inv.token} inv={inv} onChange={refresh} />)
          )}
        </Section.Root>
      ) : null}
    </PageFrame>
  );
}

function CreatedLink({ link, expiresAt }: Readonly<{ link: string; expiresAt: number }>) {
  const t = useT();
  const locale = useLocale();
  const [copied, copy] = useCopied();
  return (
    <>
      <InputGroup.Root label={t('admin.inviteLink')}>
        <InputGroup.Input value={link} readOnly selectOnFocus />
        <InputGroup.Addon align="inline-end">
          <InputGroup.IconButton
            icon={copied ? 'check' : 'copy'}
            label={copied ? t('common.copied') : t('common.copy')}
            onPress={() => void copy(link)}
          />
        </InputGroup.Addon>
      </InputGroup.Root>
      <Row gap={10} align="center" wrap>
        <Badge tone="success">
          {t('admin.expiresOn', {
            date: new Date(expiresAt * 1000).toLocaleDateString(intlLocale(locale)),
          })}
        </Badge>
      </Row>
      <Text variant="meta" color="textDim">
        {t('admin.inviteShareHint')}
      </Text>
    </>
  );
}

function PendingInviteRow({ inv, onChange }: Readonly<{ inv: Invite; onChange: () => void }>) {
  const confirm = useConfirm();
  const t = useT();
  const locale = useLocale();
  const { client } = useAuth();
  const [copied, copy] = useCopied();
  const [revoking, setRevoking] = useState(false);
  const [now] = useState(() => Date.now());

  const daysLeft = Math.max(0, Math.ceil((inv.expiresAt * 1000 - now) / DAY_MS));
  const labels = PERMISSIONS.filter((p) => inv.permissions.includes(p.key)).map((p) =>
    t(p.labelKey),
  );
  const expiresOn = t('admin.expiresOn', {
    date: new Date(inv.expiresAt * 1000).toLocaleDateString(intlLocale(locale)),
  });

  async function revoke() {
    const ok = await confirm({
      title: t('admin.revoke'),
      message: t('admin.confirmRevokeInvite'),
      confirmLabel: t('admin.revoke'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) {
      return;
    }
    setRevoking(true);
    try {
      await client.accounts.revokeInvite(inv.token);
      onChange();
    } finally {
      setRevoking(false);
    }
  }

  return (
    <Surface elevated pad="none" px={18} py={14}>
      <Row gap={14} align="center" wrap>
        <IconWell name="mail" size="sm" />
        <Box flex minW={180} gap={2}>
          <Text variant="label" lines={1}>
            {labels.join(' · ') || t('permissions.playback')}
          </Text>
          <Text variant="meta" color="textDim" lines={1}>
            {inv.createdBy
              ? `${expiresOn} · ${t('admin.inviteBy', { name: inv.createdBy })}`
              : expiresOn}
          </Text>
        </Box>
        <Badge tone={daysLeft <= 1 ? 'warning' : 'neutral'}>
          {t('admin.inviteDaysLeft', { count: daysLeft })}
        </Badge>
        <Row gap={8} align="center">
          <Button
            variant="glass"
            size="sm"
            icon={copied ? 'check' : 'copy'}
            label={copied ? t('common.linkCopied') : t('common.copy')}
            onPress={() => void copy(joinUrl(inv.token))}
          />
          <Button
            variant="danger"
            size="sm"
            label={t('admin.revoke')}
            loading={revoking}
            onPress={() => void revoke()}
          />
        </Row>
      </Row>
    </Surface>
  );
}
