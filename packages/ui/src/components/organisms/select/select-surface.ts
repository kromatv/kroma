// The contract between <Select>'s trigger and its open options (see
// ./select-options).

import type { RefObject } from 'react';
import type { View } from 'react-native';
import type { SurfacePresentation } from '#ui/lib/surface/surface-presentation.hook';
import type { SelectDismissReason, SelectOption } from './select-context';
import type { SelectEntry } from './select-tree';

export type SelectPresentation = SurfacePresentation;

export interface SelectSurfaceProps {
  open: boolean;
  presentation: SelectPresentation;
  label: string | undefined;
  options: readonly SelectOption[];
  entries: readonly SelectEntry[];
  values: readonly string[];
  multiple: boolean;
  onPick: (next: string) => void;
  onDismiss: (reason: SelectDismissReason) => void;
  anchor: RefObject<View | null>;
}
