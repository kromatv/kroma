import { useLocale, useT } from '@kromatv/ui';
import { Select } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { TRACK_FACE, trackChoices } from '#web/features/accounts/account/track-choices';
import type { TrackLanguage } from '#web/features/accounts/account/track-language';
import { PrefRow, type useSave } from '#web/features/accounts/account/ui';
import { useTrackLanguage } from '#web/features/accounts/account/use-track-language.hook';

interface TrackLanguageRowProps {
  track: TrackLanguage;
  save: ReturnType<typeof useSave>;
}

/** One preferred playback language, saved through `save` the moment it is
 *  picked. */
export function TrackLanguageRow({ track, save }: Readonly<TrackLanguageRowProps>) {
  const t = useT();
  const locale = useLocale();
  const { value, choose } = useTrackLanguage(track, save);
  const choices = useMemo(() => trackChoices(track, { t, locale }), [track, t, locale]);
  const { name, desc, icon } = TRACK_FACE[track];
  return (
    <PrefRow
      icon={icon}
      label={t(name)}
      desc={t(desc)}
      control={
        <Select.Root label={t(name)} value={value} onValueChange={choose}>
          <Select.Trigger />
          {choices.map((choice) => (
            <Select.Item key={choice.value} value={choice.value} label={choice.label} />
          ))}
        </Select.Root>
      }
    />
  );
}
