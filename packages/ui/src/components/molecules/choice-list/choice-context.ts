import type { CheckboxSize } from '#ui/components/atoms/checkbox';
import type { RowGround } from '#ui/components/molecules/list-row';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { partContext } from '#ui/lib/parts/part-context';

/** How a <ChoiceList.Root> stands its choices. See its `layout` prop. */
export type ChoiceLayout = 'rows' | 'tiles';

export const FACE: Record<ControlSize, CheckboxSize> = { sm: 'sm', md: 'sm', tv: 'tv' };

interface ChoiceState {
  mode: 'single' | 'multiple';
  layout: ChoiceLayout;
  size: ControlSize;
  ground: RowGround;
  invalid: boolean;
  picked: (value: string) => boolean;
  toggle: (value: string) => void;
}

export const [ChoiceContext, useChoice] = partContext<ChoiceState>('ChoiceList.Root');

export const [ItemContext, useItem] = partContext<{ value: string; on: boolean }>(
  'ChoiceList.Item',
);
