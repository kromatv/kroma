import type { ReportCategory } from '@kromatv/client/reports';
import { useT } from '@kromatv/ui';
import { Box, Chip, Icon, ListRow, Rail, REPORT_CATEGORIES, Text } from '@kromatv/ui/kit';
import type { ReportEpisode } from '#tv/shared/navigation/router';

export function GroupLabel({ text }: Readonly<{ text: string }>) {
  return (
    <Text variant="overlineTv" color="text/45">
      {text}
    </Text>
  );
}

interface SubjectChipProps {
  id: string;
  label: string;
  selectedId: string;
  onSelect: (id: string) => void;
}

function SubjectChip({ id, label, selectedId, onSelect }: Readonly<SubjectChipProps>) {
  const selected = id === selectedId;
  return (
    <Chip
      variant="surface"
      size="tv"
      focusScale={1.05}
      active={selected}
      pressed={selected}
      label={label}
      onPress={() => onSelect(id)}
    />
  );
}

/**
 * What the report is about: the title itself, or one of its episodes. Only a
 * series gets this row a film is its own subject.
 */
export function SubjectRow({
  episodes,
  selectedId,
  wholeId,
  onSelect,
}: Readonly<{
  episodes: ReportEpisode[];
  selectedId: string;
  wholeId: string;
  onSelect: (id: string) => void;
}>) {
  const t = useT();
  const choice = { selectedId, onSelect };
  return (
    <Box gap={12}>
      <GroupLabel text={t('report.subject')} />
      <Rail.Root inset={6} gap={10}>
        <SubjectChip id={wholeId} label={t('report.subjectWhole')} {...choice} />
        {episodes.map((episode) => (
          <SubjectChip key={episode.id} {...episode} {...choice} />
        ))}
      </Rail.Root>
    </Box>
  );
}

interface CategoryRowProps {
  category: (typeof REPORT_CATEGORIES)[number];
  selected: ReportCategory | null;
  onSelect: (category: ReportCategory) => void;
  autoFocus: boolean;
}

function CategoryRow({ category, selected, onSelect, autoFocus }: Readonly<CategoryRowProps>) {
  const t = useT();
  const { key, icon, labelKey, hintKey } = category;
  const chosen = key === selected;
  return (
    <ListRow.Root
      autoFocus={autoFocus}
      icon={icon}
      chevron={false}
      role="option"
      selected={chosen}
      onPress={() => onSelect(key)}
    >
      <ListRow.Label>{t(labelKey)}</ListRow.Label>
      <ListRow.Hint>{t(hintKey)}</ListRow.Hint>
      <ListRow.Trailing>
        {chosen ? <Icon name="check" size={22} color="accentText" /> : null}
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

/** The categories, one focusable row each; the chosen one keeps a check so the
 * choice survives moving focus away to the send button. */
export function CategoryRows(choice: Readonly<Pick<CategoryRowProps, 'selected' | 'onSelect'>>) {
  const t = useT();
  return (
    <Box gap={12}>
      <GroupLabel text={t('report.category')} />
      <Box gap={10}>
        {REPORT_CATEGORIES.map((category, index) => (
          <CategoryRow key={category.key} category={category} autoFocus={index === 0} {...choice} />
        ))}
      </Box>
    </Box>
  );
}

/** The confirmation that replaces the form once the report is in. */
export function ReportSent() {
  const t = useT();
  return (
    <Box center gap={24} py={80}>
      <Box w={104} h={104} center radius="pill" bg="accent">
        <Icon name="check" size={48} color="accentInk" thickness={2.4} />
      </Box>
      <Text variant="headingTv" textAlign="center" maxW={620}>
        {t('report.sent')}
      </Text>
    </Box>
  );
}
