import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { PaneRow } from './pane-row.component';
import { type SettingsPane, paneId } from './panes';
import type { PaneRowEvents } from './use-pane-focus.hook';

interface PaneSectionsProps {
  sections: readonly (readonly SettingsPane[])[];
  active: SettingsPane | undefined;
  events: PaneRowEvents;
}

/** The left pane's rows, section by section: the focus enters on the first. */
export function PaneSections({ sections, active, events }: Readonly<PaneSectionsProps>) {
  const s = useStyles(sDefinition);
  const first = sections[0]?.[0];
  return sections.map((section, index) => (
    <Box key={section.map(paneId).join()} style={index > 0 ? s.section : s.first}>
      {section.map((pane) => (
        <PaneRow
          key={paneId(pane)}
          pane={pane}
          active={pane === active}
          entry={pane === first}
          events={events}
        />
      ))}
    </Box>
  ));
}

const sDefinition = styles({
  first: { gap: 10 },
  section: { gap: 10, mt: 32 },
});
