import type { IconDesign } from '../../design/icon-design';
import { useIcon } from '../state/studio-context';
import { Amount } from './amount.component';

interface ShareProps {
  label: string;
  part: 'size' | 'shadow' | 'gloss' | 'grain';
  min?: number;
  max?: number;
}

/** A part of the design that is a share of the whole, in percent. */
export function Share({ label, part, min = 0, max = 100 }: Readonly<ShareProps>) {
  const { design, change } = useIcon();
  const next = (percent: number): Partial<IconDesign> => ({ [part]: percent / 100 });
  return (
    <Amount
      label={label}
      value={Math.round(design[part] * 100)}
      min={min}
      max={max}
      unit=" %"
      onChange={(percent) => change(next(percent), part)}
    />
  );
}
