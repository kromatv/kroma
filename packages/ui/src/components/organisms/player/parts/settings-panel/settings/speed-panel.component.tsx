import { useT } from '#ui/services/i18n';
import { type Picking, PickList } from './pick-list.component';
import { speedLabel } from './speed-label';

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/** Playback-speed picker (§5). */
export function SpeedPanel(picking: Readonly<Picking<number>>) {
  const t = useT();
  const options = RATES.map((rate) => ({ value: rate, label: speedLabel(t, rate) }));

  return <PickList options={options} {...picking} />;
}
