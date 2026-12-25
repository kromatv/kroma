import { useT } from '@kromatv/ui';
import {
  BackButton,
  Badge,
  Box,
  colors,
  FocusScroll,
  gradient,
  SplashBackdrop,
  TopFade,
  space,
  styles,
  Text,
} from '@kromatv/ui/kit';
import { memo, type ReactNode } from 'react';
import { AUTH_SCREENS } from '#tv/shared/navigation/nav-policy';
import { useHandoffBeacon } from '#tv/shared/providers/handoff-beacon';
import { type TvChrome, useNav } from '#tv/shared/navigation/router';
import { ScreenClock } from '#tv/shared/ui/clock.component';
import { useSplashCovers } from '#tv/shared/ui/use-splash-covers.hook';

const BACK_BOTTOM = 96;
const HEADING_ROOM = 360;

export const RADIAL_GROUND = gradient(
  `radial-gradient(120% 90% at 50% 0%, #15131C, ${colors.bg} 68%)`,
);

// One for the whole gate, drawn by the outlet: `/api/splash` answers a new random sample every
// time, and the covers would change at each step.
const GateBackdrop = memo(function GateBackdrop() {
  const covers = useSplashCovers();
  return (
    <Box fill style={RADIAL_GROUND}>
      <SplashBackdrop covers={covers} />
    </Box>
  );
});

/**
 * The routes that wear the gate's artwork: every screen built on
 * {@link AuthScreen}. Derived from the access table rather than hand-listed, so
 * a new signed-out screen cannot get the guard and silently lose the artwork -
 * `ACCESS` is exhaustive by type, a literal here would not be. The two extras
 * are the signed-in screens that still use {@link AuthScreen}.
 *
 * `under: true`: decorative, never a focus target. Handed to
 * `<TvNavProvider chrome={…}>`.
 */
export const AUTH_BACKDROP: TvChrome = {
  routes: [...AUTH_SCREENS, 'profileMenu', 'report'],
  render: GateBackdrop,
  under: true,
};

/** The shared centred scaffold for the TV auth / connect / pin screens: the
 * artwork is the outlet's (see {@link AUTH_BACKDROP}), so this brings only the
 * scroll, the pinned Back button - which self-hides at the signed-out root -
 * and the beacon this TV is waiting under, on whichever gate screen it is
 * showing. */
export function AuthScreen({ children }: Readonly<{ children: ReactNode }>) {
  const nav = useNav();
  const t = useT();
  return (
    <Box fill z={10}>
      {/* Before the scroll: the navigator goes by the tree, and drawn last this button would be
          below every row. */}
      {nav.canGoBack ? (
        <Box absolute start={64} top={0} h={140} justify="center" z={20}>
          <BackButton onPress={nav.back} label={t('common.back')} />
        </Box>
      ) : null}
      <TopFade inset={BACK_BOTTOM}>
        <FocusScroll offsetFromStart={HEADING_ROOM} style={s.scroll} contentStyle={s.content}>
          {children}
        </FocusScroll>
      </TopFade>
      <ScreenClock />
      <BeaconMark />
    </Box>
  );
}

/** The name and check string a phone lists this television under, while it
 * waits under a beacon. */
export function BeaconMark() {
  const t = useT();
  const beacon = useHandoffBeacon();
  if (!beacon) {
    return null;
  }
  return (
    <Box style={s.beacon} pointerEvents="none">
      <Text variant="labelTv" color="textDim">
        {t('handoff.tvBeacon', { name: beacon.name })}
      </Text>
      <Badge tone="neutral" size="tv">
        {t('handoff.tvCheck', { check: beacon.check })}
      </Badge>
    </Box>
  );
}

const s = styles({
  scroll: { flex: true },
  // On the content, so it centres when it fits and scrolls from the top when it does not.
  content: { grow: 1, center: true, px: 40, py: 48 },
  beacon: {
    absolute: true,
    start: space[16],
    bottom: space[10],
    row: true,
    align: 'center',
    gap: space[3],
  },
});
