import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  Icon,
  type IconName,
  IconWell,
  ListRow,
  listRowVariants,
  Skeleton,
  styles,
  Text,
} from '@kromatv/ui/kit';
import type { ServerProbe } from '#tv/shared/health/use-servers-health.hook';
import { ServerStatusPill } from '#tv/features/accounts/server-status.component';

const META_LINE = 32;

/**
 * One server in the add-profile list. Everything but the address comes from
 * the server's own `/api/health` answer; until it lands, renders the
 * saved/host name with a placeholder meta line.
 */
export function ServerRow({
  address,
  fallbackName,
  isNew,
  probe,
  autoFocus,
  onPress,
}: Readonly<{
  address: string;
  fallbackName: string;
  isNew?: boolean;
  probe?: ServerProbe;
  autoFocus?: boolean;
  onPress: () => void;
}>) {
  const t = useT();
  const name = probe?.name || fallbackName;
  const meta = metaOf(probe, t);

  return (
    <ListRow.Root onPress={onPress} autoFocus={autoFocus}>
      <ListRow.Leading>
        <IconWell name="server-2" />
      </ListRow.Leading>
      <Box row align="center" gap={9}>
        <ListRow.Label>{name}</ListRow.Label>
        {isNew ? (
          <Badge tone="info" size="tv">
            {t('addProfile.new')}
          </Badge>
        ) : null}
      </Box>
      <Text variant="metaTv" lines={1} color="textDim">
        {address}
      </Text>
      {/* A fixed height: the line arrives one probe late, and the list must not move under the
          focus. */}
      <Box h={META_LINE} justify="center">
        <MetaLine meta={meta} pending={probe === undefined} />
      </Box>
      <ListRow.Trailing>
        <ServerStatusPill probe={probe} />
        <Icon name="chevron-right" size={22} color="textDim" />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

/** The list's non-server row ("Ajouter manuellement"). */
export function ActionRow({
  icon,
  title,
  sub,
  autoFocus,
  onPress,
}: Readonly<{
  icon: IconName;
  title: string;
  sub: string;
  autoFocus?: boolean;
  onPress: () => void;
}>) {
  return (
    <ListRow.Root icon={icon} autoFocus={autoFocus} onPress={onPress}>
      <ListRow.Label>{title}</ListRow.Label>
      <ListRow.Hint>{sub}</ListRow.Hint>
    </ListRow.Root>
  );
}

/** Placeholder shown while LAN discovery is still looking. Deliberately not
 * focusable, so the remote walks straight past it. */
export function ServerRowSkeleton() {
  return (
    <Box style={[listRowVariants({ size: 'tv' }).root, s.ghost]}>
      <Skeleton w={42} h={42} radius="xl" />
      <Box flex minW={0} gap={14}>
        <Skeleton w={260} h={20} radius="pill" />
        <Skeleton w={180} h={18} radius="pill" />
      </Box>
      <Skeleton w={84} h={18} radius="pill" />
    </Box>
  );
}

function MetaLine({ meta, pending }: Readonly<{ meta: string | null; pending: boolean }>) {
  if (meta) {
    return (
      <Text variant="footnoteTv" lines={1} style={s.meta} color="text/42">
        {meta}
      </Text>
    );
  }
  return pending ? <Skeleton w={220} h={16} radius="pill" /> : null;
}

function metaOf(probe: ServerProbe | undefined, t: Translate): string | null {
  if (!probe?.online) {
    return null;
  }
  const parts: string[] = [];
  if (probe.version) {
    parts.push(`v${probe.version}`);
  }
  if (probe.items !== undefined) {
    parts.push(t('person.titleCount', { count: probe.items }));
  }
  if (probe.shows) {
    parts.push(t('addProfile.showCount', { count: probe.shows }));
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

const s = styles({
  meta: { fontWeight: '600', letterSpacing: 0.2 },
  ghost: { opacity: 0.55 },
});
