import { SegmentGroup } from '@kromatv/ui/kit';

interface SegmentsProps<Option extends string> {
  label: string;
  options: readonly Option[];
  value: Option;
  labelOf: (option: Option) => string;
  size?: 'sm';
  stretch?: boolean;
  onPick: (next: Option) => void;
}

/** One choice among a few, all of them in sight. */
export function Segments<Option extends string>({
  options,
  labelOf,
  onPick,
  ...group
}: Readonly<SegmentsProps<Option>>) {
  return (
    <SegmentGroup.Root onValueChange={onPick} {...group}>
      {options.map((option) => (
        <SegmentGroup.Item key={option} value={option}>
          <SegmentGroup.Label>{labelOf(option)}</SegmentGroup.Label>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}
