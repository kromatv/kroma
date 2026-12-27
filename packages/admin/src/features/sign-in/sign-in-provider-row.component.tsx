import { resolveImageUrl } from '@kromatv/core';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  Focusable,
  Icon,
  ListRow,
  ProviderMark,
  Row,
  styles,
  useBreakpoint,
  useControlMetrics,
} from '@kromatv/ui/kit';
import type { SignInDraft, SignInState } from '#admin/features/sign-in/sign-in-draft.hook';
import type { ProviderForm } from '#admin/shared/sign-in/sign-in-form';
import { MoveButtons, type Place } from '#admin/shared/sign-in/sign-in-methods.component';
import { markOf } from '#admin/shared/sign-in/sign-in-presets';
import { ProviderSwitch } from '#admin/features/sign-in/sign-in-provider-switch.component';

const s = styles({
  line: { px: 0, py: 0 },
  header: { row: true, align: 'center', gap: 12 },
  row: { gap: 4, '@md': { gap: 12 } },
});

interface RowProps {
  provider: ProviderForm;
  state: SignInState;
  draft: SignInDraft;
  place: Place;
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

function RowTitle({ provider: p, name }: Readonly<{ provider: ProviderForm; name: string }>) {
  const t = useT();
  return (
    <Box grow={1} shrink={1} minW={0}>
      <Row wrap gap={8}>
        <ListRow.Label>{name}</ListRow.Label>
        <StatusBadge provider={p} />
        {p.fromEnv ? <Badge tone="neutral">{t('admin.signInFromEnv')}</Badge> : null}
      </Row>
      <ListRow.Hint lines={2}>
        {p.issuer ? hostOf(p.issuer) : t('admin.signInNoAddress')}
      </ListRow.Hint>
    </Box>
  );
}

interface OpenerProps {
  provider: ProviderForm;
  name: string;
  mark: string | null;
  onOpen: () => void;
}

function RowOpener({ provider: p, name, mark, onOpen }: Readonly<OpenerProps>) {
  const { px, py } = useControlMetrics();
  const room = { paddingHorizontal: px, paddingVertical: py };
  return (
    <Focusable style={[s.header, room]} label={name} onPress={onOpen}>
      <Box center w={38} h={38} shrink={0}>
        <ProviderMark icon={p.icon} src={mark} size={30} />
      </Box>
      <RowTitle provider={p} name={name} />
      <Icon name="chevron-right" size={16} color="textDim" />
    </Focusable>
  );
}

/** One provider in the list: who it is, whether people can use it, its place
 * and, where there is room, its switch. Opens its form. */
export function ProviderRow({ provider: p, state, draft, place }: Readonly<RowProps>) {
  const t = useT();
  const { apiBase } = useAdminHost();
  const phone = useBreakpoint() === 'base';
  const { px } = useControlMetrics();
  const name = p.label || t('admin.signInUntitled');
  const mark = resolveImageUrl(apiBase, markOf(state.catalog, p.preset));
  return (
    <ListRow.Line style={s.line}>
      <Row pe={px} style={s.row}>
        <Box grow={1} shrink={1} minW={0}>
          <RowOpener provider={p} name={name} mark={mark} onOpen={() => draft.open(p.key)} />
        </Box>
        <MoveButtons name={name} {...place} />
        {phone ? null : <ProviderSwitch provider={p} draft={draft} />}
      </Row>
    </ListRow.Line>
  );
}
