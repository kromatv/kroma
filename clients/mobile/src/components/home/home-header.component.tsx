import {
  Box,
  Chip,
  radius as cornerRadius,
  growth,
  Icon,
  IconButton,
  styles,
  Text,
  fontSizes as textSizes,
  useStyles,
} from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { use } from 'react';
import { CastIconButton } from '#mobile/components/cast/cast-icon-button.component';
import { KromaLockup } from '#mobile/components/kroma-lockup.component';
import { NotificationBell } from '#mobile/components/notification-bell.component';
import { PinnedTop } from '#mobile/components/pinned-top.component';
import { ProgressRing } from '#mobile/components/progress-ring.component';
import type { BarFade } from '#mobile/lib/bar-fade';
import { useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { NavBesideContext } from '#mobile/lib/layout';
import { useServerReachable } from '#mobile/lib/offline/offline';
import { useSession } from '#mobile/lib/session';

function DownloadsGlyph() {
  const s = useStyles(sDefinition);

  const downloads = useDownloads();
  const pending = downloads.downloading.length + downloads.queuedItems.length;
  if (pending === 0) {
    return <Icon name="download" size={22} thickness={2} />;
  }
  const progress = downloads.downloading[0]?.progress ?? -1;
  return (
    <Box style={s.dlGlyph}>
      <ProgressRing progress={progress} size={26} thickness={2.5} />
      {progress >= 0 ? (
        <Box pointerEvents="none" style={s.dlArrow}>
          <Icon name="download" size={12} thickness={2.6} />
        </Box>
      ) : null}
      {pending > 1 ? (
        <Box style={s.dlCount}>
          <Text maxFontSizeMultiplier={growth.none} style={s.dlCountText}>
            {pending}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}

function CastOrOffline() {
  const t = useT();
  if (useServerReachable()) {
    return <CastIconButton />;
  }
  return <Chip variant="subtle" icon="cloud-off" label={t('connection.offline')} />;
}

/** The top of the home, which stays while the home scrolls: the brand, then
 *  where to play, the downloads and the notifications. */
export function HomeHeader({ fade }: Readonly<{ fade: BarFade }>) {
  const s = useStyles(sDefinition);

  const router = useRouter();
  const kids = useSession().user?.kids === true;
  const brandInSidebar = use(NavBesideContext) > 0;
  return (
    <PinnedTop fade={fade}>
      <Box style={s.header}>
        <Box style={s.brandRow}>
          {brandInSidebar ? null : <KromaLockup height={20} kids={kids} />}
        </Box>
        <Box style={s.headerActions}>
          <CastOrOffline />
          <IconButton
            variant="ghost"
            diameter={40}
            glyph={22}
            hitSlop={10}
            onPress={() => router.push('/downloads')}
          >
            <DownloadsGlyph />
          </IconButton>
          <NotificationBell />
        </Box>
      </Box>
    </PinnedTop>
  );
}

const sDefinition = styles({
  header: { row: true, between: true, align: 'center' },
  brandRow: { row: true, align: 'center' },
  // The buttons carry their own 40pt targets, so this gap spaces glyphs, not
  // touch areas.
  headerActions: { row: true, align: 'center', gap: 6 },
  dlGlyph: { center: true, w: 26, h: 26 },
  dlArrow: { absolute: true, top: 0, end: 0, bottom: 0, start: 0, center: true },
  dlCount: {
    absolute: true,
    top: -5,
    end: -8,
    center: true,
    h: 15,
    minW: 15,
    px: 3,
    bg: 'accent',
    radius: cornerRadius.sm,
  },
  dlCountText: { color: 'accentInk', fontSize: textSizes.micro, fontWeight: '700' },
});
