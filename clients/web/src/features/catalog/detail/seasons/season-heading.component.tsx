import { useT } from '@kromatv/ui';
import { Box, Button, classes, Row, Text, useStyles } from '@kromatv/ui/kit';
import { isOpen } from '#web/features/catalog/detail/seasons/season-rows';
import type { TitleRequestState } from '#web/features/catalog/detail/use-title-request.hook';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import { page } from '#web/shared/ui';

type Props = Readonly<{ season: TitleSeason; request: TitleRequestState }>;

function SeasonAsk({ season, request }: Props) {
  const t = useT();
  if (!request.view.canRequest || !request.view.seasons.some(isOpen)) {
    return null;
  }
  return (
    <Row wrap gap={8}>
      {isOpen(season) ? (
        <Button
          variant="outline"
          size="sm"
          label={t('requests.askForSeason', { number: season.number })}
          onPress={() => request.requestSeason(season.number)}
          disabled={request.busy}
        />
      ) : null}
      <Button
        variant="ghost"
        size="sm"
        label={t('requests.askForAllSeasons')}
        onPress={request.requestAllSeasons}
        disabled={request.busy}
      />
    </Row>
  );
}

/** Heads the episodes, with the buttons that ask for the season on screen and
 * for all of them while either is still missing. */
export function SeasonHeading({ season, request }: Props) {
  const pageScoped = useStyles(page);
  const t = useT();
  return (
    <div className={classes(pageScoped.gutter)}>
      <Box row wrap align="center" between gap={12} mb={16}>
        <h2>
          <Text variant="h2">{t('content.episodes')}</Text>
        </h2>
        <SeasonAsk season={season} request={request} />
      </Box>
    </div>
  );
}
