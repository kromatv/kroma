import {
  ModuleFailed,
  ModuleLoading,
  useAdminHost,
  useFetch,
  useT,
} from '@kromatv/sdk';
import {
  Grid,
  PageHeader,
  PosterCard,
  SegmentGroup,
} from '@kromatv/ui/kit';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';

const CHOICES = ['30', '60', '90', '120'];
const NIGHT = ['#312e81', '#0f172a'] as const;

export default function BedtimePage() {
  const t = useT();
  const navigate = useNavigate();
  const { client } = useAdminHost();
  const [minutes, setMinutes] = useState('90');
  const films = useFetch(['films'], () => client.media.movieCards());

  if (films.failed) {
    return <ModuleFailed />;
  }
  if (!films.data) {
    return <ModuleLoading />;
  }
  const inTime = films.data.filter(
    ({ durationMs }) =>
      durationMs && durationMs <= Number(minutes) * 60_000,
  );
  return (
    <>
      <PageHeader.Root mb={24}>
        <PageHeader.Title>{t('page.title')}</PageHeader.Title>
        <PageHeader.Subtitle>
          {t('page.inTime', { count: inTime.length })}
        </PageHeader.Subtitle>
        <PageHeader.Actions>
          <SegmentGroup.Root
            label={t('page.timeLeft')}
            value={minutes}
            onValueChange={setMinutes}
          >
            {CHOICES.map((choice) => (
              <SegmentGroup.Item key={choice} value={choice}>
                <SegmentGroup.Label>
                  {t('page.minutes', { count: choice })}
                </SegmentGroup.Label>
              </SegmentGroup.Item>
            ))}
          </SegmentGroup.Root>
        </PageHeader.Actions>
      </PageHeader.Root>
      <Grid min={160} gap={20}>
        {inTime.map((film) => (
          <PosterCard
            key={film.id}
            title={film.title}
            art={client.media.artwork.posterFor(film, 320)}
            tint={NIGHT}
            onPress={() => void navigate({ to: `/movies/${film.id}` })}
          />
        ))}
      </Grid>
    </>
  );
}
