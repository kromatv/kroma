import type { ControlSize } from '#ui/lib/field/field-shell';
import { partContext } from '#ui/lib/parts/part-context';

interface SelectionBarState {
  size: ControlSize;
  compact: boolean;
  onClear: () => void;
}

const [SelectionBarContext, useSelectionBar] = partContext<SelectionBarState>('SelectionBar.Root');

export type { SelectionBarState };
export { SelectionBarContext, useSelectionBar };
