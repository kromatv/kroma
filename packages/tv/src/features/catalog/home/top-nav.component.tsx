import type { MessageKey } from '@kromatv/i18n';
import { useFlag } from '@kromatv/core/react';
import { useT } from '@kromatv/ui';
import {
  Avatar,
  BackButton,
  Box,
  radius as cornerRadius,
  Focusable,
  FocusRegion,
  FocusSlot,
  gradient,
  type IconName,
  NavPill,
  style,
  styles,
} from '@kromatv/ui/kit';
import { useContext } from 'react';
import { TopBarCtx } from '#tv/shared/navigation/focus-places';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';
import { type TvNav, useNav } from '#tv/shared/navigation/router';
import { CastRemotes } from '#tv/shared/cast/cast-remotes.component';
import { ConnectionStatus } from '#tv/features/catalog/home/connection-status.component';
import { KromaMark, WallClock } from '#tv/shared/ui';
import { SCRIM_HEIGHT, topBarRamp } from '#tv/features/catalog/home/top-bar-ramp';

export type NavKey = 'home' | 'films' | 'series' | 'genres' | 'mylist' | 'search';

interface NavEntry {
  key: NavKey;
  icon: IconName;
  label: MessageKey;
  go: (nav: TvNav) => void;
  expect?: (nav: TvNav) => void;
}

const ENTRIES: readonly NavEntry[] = [
  { key: 'home', icon: 'home', label: 'nav.home', go: (nav) => nav.home() },
  {
    key: 'films',
    icon: 'movie',
    label: 'nav.films',
    go: (nav) => nav.reset('grid', { kind: 'films' }),
    expect: (nav) => nav.expect('grid', { kind: 'films' }),
  },
  {
    key: 'series',
    icon: 'device-tv',
    label: 'nav.series',
    go: (nav) => nav.reset('grid', { kind: 'series' }),
    expect: (nav) => nav.expect('grid', { kind: 'series' }),
  },
  { key: 'genres', icon: 'category', label: 'nav.genres', go: (nav) => nav.reset('genres') },
  {
    key: 'mylist',
    icon: 'bookmark',
    label: 'nav.myList',
    go: (nav) => nav.reset('grid', { kind: 'mylist' }),
    expect: (nav) => nav.expect('grid', { kind: 'mylist' }),
  },
  { key: 'search', icon: 'search', label: 'nav.search', go: (nav) => nav.reset('search') },
];

const SCRIM = topBarRamp(SCRIM_HEIGHT);

const AVATAR = style({ radius: cornerRadius.control });

/** The shared 10-foot top bar. Omitting `active` highlights nothing, which is
 * what deep screens (detail / person) want. `scrim={false}` leaves the
 * darkening to a screen that draws `topBarRamp` in its own ground. */
export function TvTopNav({ active, scrim = true }: Readonly<{ active?: NavKey; scrim?: boolean }>) {
  const nav = useNav();
  const t = useT();
  const { user } = useAuth();
  const { client, online } = useConnection();
  const homing = useFlag('newTv');

  return (
    <Box absolute start={0} end={0} top={0} z={10} px={64} py={32}>
      {scrim ? (
        <Box
          absolute
          start={0}
          end={0}
          top={0}
          h={SCRIM_HEIGHT}
          pointerEvents="none"
          style={gradient(SCRIM)}
        />
      ) : null}
      {/* A television moves focus in a straight line, so a full-width band makes the pill reachable
          by Up from anywhere. */}
      <FocusRegion style={s.band}>
        {/* The bar outlives its screens, and a button that registers later lands at the end of the
            band's order: the slot holds first place. */}
        <FocusSlot>
          <Box row align="center" gap={16}>
            {nav.canGoBack ? <BackButton onPress={nav.back} label={t('common.back')} /> : null}
            <KromaMark size={28} kids={user?.kids === true} />
          </Box>
        </FocusSlot>
        <FocusRegion ref={useContext(TopBarCtx)}>
          <NavPill.Root size="tv" label={t('nav.menu')}>
            <NavPill.Backdrop amount={16} />
            {ENTRIES.map(({ key, icon, label, go, expect }) => (
              <NavPill.Item
                key={key}
                icon={icon}
                label={t(label)}
                active={active === key}
                preferred={homing && active === key}
                onPress={() => go(nav)}
                onFocus={() => expect?.(nav)}
              />
            ))}
          </NavPill.Root>
        </FocusRegion>
        <Box row align="center" gap={18}>
          <CastRemotes />
          <ConnectionStatus online={online} label={t('connection.reconnecting')} />
          <WallClock />
          {user ? (
            <Focusable
              onPress={() => nav.go('profileMenu')}
              label={user.username}
              focusScale={1.08}
              style={AVATAR}
            >
              <Avatar
                name={user.username}
                seed={user.id}
                size={44}
                roundness={0.25}
                src={client?.media.artwork.resolve(user.avatarUrl, 44)}
              />
            </Focusable>
          ) : null}
        </Box>
      </FocusRegion>
    </Box>
  );
}

const s = styles({
  band: { w: '100%', align: 'center', justify: 'space-between' },
});
