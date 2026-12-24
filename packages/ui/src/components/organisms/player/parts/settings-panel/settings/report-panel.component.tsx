import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import type { PlayerReportCategory } from '#ui/components/organisms/player/media-types';
import { useStyles } from '#ui/core';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { REPORT_CATEGORIES } from '#ui/lib/player/report-categories';
import { useT } from '#ui/services/i18n';
import { panel } from './panel-style';
import { usePanelText } from './panel-text.hook';
import { useReport } from './report.hook';
import { SelectRow } from './select-row.component';

// A category and nothing else: no free-text field mid-film. Details belong to
// the detail page's report screen.
interface ReportPanelProps {
  onReport: (category: PlayerReportCategory) => Promise<void>;
}

export function ReportPanel({ onReport }: Readonly<ReportPanelProps>) {
  const s = useStyles(panel);
  const text = usePanelText();
  const t = useT();
  const { state, send } = useReport(onReport);

  // The panel becomes its own receipt rather than closing itself: closing
  // playback chrome from under the viewer loses their place in the film.
  if (state === 'done') {
    return (
      <Box style={s.panelList}>
        <Text style={[text.heading, s.loose]}>{t('report.sent')}</Text>
      </Box>
    );
  }

  return (
    <FocusColumn style={s.panelList}>
      {REPORT_CATEGORIES.map((category, i) => (
        <Category key={category.key} category={category} autoFocus={i === 0} onPick={send} />
      ))}
      {state === 'failed' ? (
        <Text style={[text.label, s.loose]} color="danger">
          {t('report.failed')}
        </Text>
      ) : null}
    </FocusColumn>
  );
}

interface CategoryProps {
  category: (typeof REPORT_CATEGORIES)[number];
  autoFocus: boolean;
  onPick: (category: PlayerReportCategory) => void;
}

function Category({ category, autoFocus, onPick }: Readonly<CategoryProps>) {
  const t = useT();

  return (
    <SelectRow
      label={t(category.labelKey)}
      sub={t(category.hintKey)}
      autoFocus={autoFocus}
      onActivate={() => onPick(category.key)}
    />
  );
}
