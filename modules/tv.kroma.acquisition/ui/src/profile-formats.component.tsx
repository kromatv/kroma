import { useT } from '@kromatv/module-sdk';
import { Box, Callout } from '@kromatv/ui/kit';
import { EmptyNote } from './empty-note.component';
import { FormatScores, type FormatScoresProps } from './format-scores.component';
import { bestPositiveScore } from './preferred-languages';
import { PreferredLanguagesBox } from './preferred-languages-box.component';
import { ProfileThresholds } from './profile-thresholds.component';
import { RankingPreview } from './ranking-preview.component';
import type { QualityProfile } from './rules-schemas';

export function ProfileFormats({ profile, formats, onChange }: Readonly<FormatScoresProps>) {
  const t = useT();
  if (formats.length === 0) {
    return (
      <EmptyNote icon="flask" title={t('acq.formatsEmpty')} hint={t('acq.formatsEmptyHint')} />
    );
  }
  return (
    <Box gap={16}>
      <ProfileThresholds profile={profile} onChange={onChange} />
      <UpgradeReachWarning profile={profile} />
      <PreferredLanguagesBox profile={profile} formats={formats} onChange={onChange} />
      <RankingPreview profile={profile} />
      <FormatScores profile={profile} formats={formats} onChange={onChange} />
    </Box>
  );
}

function UpgradeReachWarning({ profile }: Readonly<{ profile: QualityProfile }>) {
  const t = useT();
  const best = bestPositiveScore(profile);
  if (best === 0 || profile.upgradeUntilScore >= best) {
    return null;
  }
  return (
    <Callout.Root tone="accent" icon="alert-triangle">
      <Callout.Title>{t('acq.upgradeReachTitle')}</Callout.Title>
      <Callout.Detail>
        {t('acq.upgradeReachHint', { have: profile.upgradeUntilScore, need: best })}
      </Callout.Detail>
    </Callout.Root>
  );
}
