import type { ItemId, Section } from '@kromatv/client/media';
import { entryId } from '@kromatv/core';
import { useAiSuggest, useEstimatedProgress, useT } from '@kromatv/ui';
import {
  Box,
  ProgressRing,
  RAIL_GAP,
  Rail,
  styles,
  Text,
  typeSpec as textRoles,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import {
  SUGGESTION_W,
  SuggestionCard,
} from '#tv/features/catalog/detail/suggestion-card.component';
import { useClient } from '#tv/shared/navigation/router';

const ROW_TILE = {
  pitch: SUGGESTION_W + RAIL_GAP,
  height: Math.round((SUGGESTION_W * 9) / 16),
};

interface ShelfProps {
  title: string;
  reason?: string | null;
  children: ReactNode;
}

function Shelf({ title, reason, children }: Readonly<ShelfProps>) {
  return (
    <Box mt={40} gap={16}>
      <Text style={s.label}>{title}</Text>
      {reason ? (
        <Text variant="leadTv" maxW={900} color="textMuted">
          {reason}
        </Text>
      ) : null}
      {children}
    </Box>
  );
}

function PendingRing() {
  const t = useT();
  const progress = useEstimatedProgress();
  return (
    <ProgressRing
      label={t('content.aiSuggestionsLoading')}
      value={progress}
      size={26}
      thickness={3}
      track="text/15"
      fill="text/70"
      eased={false}
    />
  );
}

function SuggestionsPending() {
  const t = useT();
  return (
    <Shelf title={t('content.aiSuggestions')}>
      <Box row align="center" gap={16}>
        <PendingRing />
        <Text variant="leadTv" color="textDim">
          {t('content.aiSuggestionsLoading')}
        </Text>
      </Box>
    </Shelf>
  );
}

function Suggestions({ section }: Readonly<{ section: Section }>) {
  return (
    <Shelf title={section.title} reason={section.reason}>
      <Rail.Root inset={0}>
        <Rail.List {...ROW_TILE}>
          {section.items.map((entry) => (
            <SuggestionCard key={entryId(entry)} entry={entry} />
          ))}
        </Rail.List>
      </Rail.Root>
    </Shelf>
  );
}

/** What the server suggests after the title `id`, with a ring while it is still
 * choosing. Nothing once it has found none or given up. */
export function TvAiSuggestRow({ id }: Readonly<{ id: ItemId }>) {
  const { section, pending } = useAiSuggest(useClient(), id);
  if (section && section.items.length > 0) {
    return <Suggestions section={section} />;
  }
  return pending ? <SuggestionsPending /> : null;
}

const s = styles({
  label: {
    fontWeight: '700',
    fontSize: textRoles.sectionTv.size,
    lineHeight: 30,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: 'text/55',
  },
});
