import { useT } from '@kromatv/ui';
import {
  BackButton,
  Box,
  FocusColumn,
  FocusRegion,
  shade,
  styles,
  useStyles,
  Veil,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { groupAvailable } from '#tv/shared/settings/groups';
import { useNav } from '#tv/shared/navigation/router';
import { BeaconMark, ScreenClock } from '#tv/shared/ui';
import { PaneDetail } from './pane-detail.component';
import { PaneSections } from './pane-sections.component';
import type { SettingsPane } from './panes';
import { SettingsPopups } from './settings-popups';
import { usePaneFocus } from './use-pane-focus.hook';

const CALM = `linear-gradient(90deg, ${shade(0.97)} 0%, ${shade(0.93)} 38%, ${shade(0.88)} 100%)`;

interface SettingsPanesProps {
  /** Above the left pane's list: the profile, or the device's mark and title. */
  header: ReactNode;
  /** The left pane, section by section, with a gap between sections. */
  sections: readonly (readonly SettingsPane[])[];
}

function shown(pane: SettingsPane): boolean {
  if (pane.kind === 'group') {
    return groupAvailable(pane.group);
  }
  return !pane.available || pane.available();
}

/** The two-pane settings screen: groups and actions on the left, and on the
 * right the rows of whichever one holds the focus, reached with Right or OK and left with Left or Back. */
export function SettingsPanes({ header, sections }: Readonly<SettingsPanesProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const nav = useNav();
  const visible = sections.map((section) => section.filter(shown)).filter((x) => x.length > 0);
  const { active, detail, visit, events, countPopup } = usePaneFocus(visible.flat());

  return (
    <SettingsPopups value={countPopup}>
      <Box fill z={10}>
        <Veil ramp={CALM} />
        <FocusRegion style={s.screen}>
          <FocusColumn style={s.side}>
            {nav.canGoBack ? (
              <Box style={s.back}>
                <BackButton onPress={nav.back} label={t('common.back')} />
              </Box>
            ) : null}
            <Box style={s.header}>{header}</Box>
            <PaneSections sections={visible} active={active} events={events} />
          </FocusColumn>
          {active ? <PaneDetail pane={active} entry={detail} visit={visit} /> : null}
        </FocusRegion>
        <ScreenClock />
        <BeaconMark />
      </Box>
    </SettingsPopups>
  );
}

const sDefinition = styles({
  screen: { flex: true, row: true },
  side: { w: '38%', ps: 96, pe: 40, pt: 56, pb: 48, bg: 'surface1' },
  back: { mb: 24, align: 'flex-start' },
  header: { mb: 32, minH: 72, justify: 'center' },
});
