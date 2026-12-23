import { audioFilterLabels } from '#ui/components/organisms/player/lib/audio-filter';
import type { AudioFilterMode } from '#ui/components/organisms/player/types';
import { useT } from '#ui/services/i18n';
import { type Picking, PickList } from './pick-list.component';

const MODES: readonly AudioFilterMode[] = ['off', 'standard', 'night', 'boost'];

/** Volume-normalizer picker (§7), with a hint. Only mounted when the controller
 * reports `audioFilterSupported`. */
export function AudioFilterPanel(picking: Readonly<Picking<AudioFilterMode>>) {
  const t = useT();
  const labels = audioFilterLabels(t);
  const options = MODES.map((mode) => ({ value: mode, label: labels[mode] }));

  return <PickList options={options} hint={t('player.audioFilterHint')} {...picking} />;
}
