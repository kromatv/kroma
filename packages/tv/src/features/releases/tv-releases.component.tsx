import { useT } from '@kromatv/ui';
import { Box, Text, useFocusNav } from '@kromatv/ui/kit';
import { BrandBar } from '#tv/features/releases/brand-bar.component';
import { ReleaseStory } from '#tv/features/releases/release-story.component';
import { useReleasePick } from '#tv/features/releases/use-release-pick.hook';
import { useReleases } from '#tv/features/releases/use-releases.hook';
import { VersionPicker } from '#tv/features/releases/version-picker.component';
import { useNav } from '#tv/shared/navigation/router';
import { RADIAL_GROUND } from '#tv/shared/ui';

export function TvReleases() {
  const nav = useNav();
  const t = useT();
  const view = useReleases();
  const { version, row, pickVersion, pickRow } = useReleasePick();
  useFocusNav({ onBack: nav.back });

  const releases = view?.releases ?? [];
  const release = releases[version];

  return (
    <Box fill overflow="hidden" style={RADIAL_GROUND}>
      <BrandBar>
        {release ? (
          <VersionPicker releases={releases} picked={version} onPick={pickVersion} />
        ) : null}
      </BrandBar>
      <Box flex minH={0} row gap={76} px={64} pt={84}>
        {view && releases.length === 0 ? (
          <Text variant="bodyTv" color="textDim">
            {t('releases.empty')}
          </Text>
        ) : null}
        {release ? <ReleaseStory release={release} picked={row} onPick={pickRow} /> : null}
      </Box>
    </Box>
  );
}
