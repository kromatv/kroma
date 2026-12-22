import type { ItemId, Section } from '@kromatv/client/media';
import { useAiSuggest, useEstimatedProgress, useT } from '@kromatv/ui';
import { Box, classes, ProgressRing, Row, Text, useStyles } from '@kromatv/ui/kit';
import { SectionPoster } from '#web/features/catalog/cards.component';
import { RailSection } from '#web/features/catalog/detail/rails/rail-section.component';
import { useAuth } from '#web/shared/lib/providers/auth';
import { PosterRail, page } from '#web/shared/ui';

const TITLE_GAP = 4;

function PendingRing() {
  const progress = useEstimatedProgress();
  return <ProgressRing value={progress} />;
}

function SuggestionsPending() {
  const pageScoped = useStyles(page);
  const t = useT();
  return (
    <RailSection title={t('content.aiSuggestions')} titleGap={TITLE_GAP}>
      <div className={classes(pageScoped.gutter)}>
        <Row gap={12} mt={12}>
          <PendingRing />
          <Text variant="meta" color="white/40">
            {t('content.aiSuggestionsLoading')}
          </Text>
        </Row>
      </div>
    </RailSection>
  );
}

function Suggestions({ section }: Readonly<{ section: Section }>) {
  const pageScoped = useStyles(page);
  return (
    <RailSection title={section.title} titleGap={TITLE_GAP}>
      {section.reason ? (
        <div className={classes(pageScoped.gutter)}>
          <Text variant="meta" color="white/45" mb={16}>
            {section.reason}
          </Text>
        </div>
      ) : (
        <Box mb={12} />
      )}
      <div className={classes(pageScoped.gutter)}>
        <PosterRail data={section.items} renderItem={(entry) => <SectionPoster entry={entry} />} />
      </div>
    </RailSection>
  );
}

/** What the server suggests after the title `id`, with a ring while it is still
 * choosing. Nothing once it has found none or given up. */
export function AiSuggestRail({ id }: Readonly<{ id: ItemId }>) {
  const { ready, user, client } = useAuth();
  const { section, pending } = useAiSuggest(client, id, { active: ready && user !== null });
  if (section && section.items.length > 0) {
    return <Suggestions section={section} />;
  }
  return pending ? <SuggestionsPending /> : null;
}
