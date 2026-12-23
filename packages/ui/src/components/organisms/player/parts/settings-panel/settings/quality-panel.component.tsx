import type { PlayerQuality } from '#ui/components/organisms/player/types';
import { type Picking, PickList } from './pick-list.component';

interface QualityPanelProps extends Picking<string> {
  qualities: readonly PlayerQuality[];
}

/**
 * Quality picker (§5). The server is remux-only, so this reflects the honest
 * source ("Auto · <source>") rather than a fake ladder.
 */
export function QualityPanel({ qualities, ...picking }: Readonly<QualityPanelProps>) {
  const options = qualities.map(({ id, label, note }) => ({ value: id, label, sub: note }));

  return <PickList options={options} {...picking} />;
}
