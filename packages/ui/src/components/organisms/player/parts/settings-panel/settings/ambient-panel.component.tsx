import {
  AMBIENT_MODES,
  type AmbientMode,
  ambientLabel,
} from '#ui/components/organisms/player/lib/ambient-light';
import { useT } from '#ui/services/i18n';
import { type Picking, PickList } from './pick-list.component';

/** The glow picker: off, or one of the four speeds a light follows the film at. */
export function AmbientPanel(picking: Readonly<Picking<AmbientMode>>) {
  const t = useT();
  const options = AMBIENT_MODES.map((mode) => ({ value: mode, label: ambientLabel(t, mode) }));

  return <PickList options={options} hint={t('player.ambientHint')} {...picking} />;
}
