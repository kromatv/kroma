// They prove that a theme reaches everything: a control still amber under Ocean, or round under
// Terminal, bypasses the tokens.

import { KROMA, KROMA_KIDS, KROMA_KIDS_LIGHT, type Theme } from '@kromatv/ui/kit';
import { ember } from './ember';
import { ocean } from './ocean';
import { terminal } from './terminal';

interface PreviewTheme {
  id: string;
  label: string;
  theme: Theme;
  /** For a theme that changes the ground itself; an accent is the same in both. */
  light?: Theme;
}

export const PREVIEW_THEMES: readonly PreviewTheme[] = [
  { id: 'kroma', label: 'KROMA', theme: KROMA },
  { id: 'kids', label: 'Kids', theme: KROMA_KIDS, light: KROMA_KIDS_LIGHT },
  { id: 'ocean', label: 'Ocean', theme: ocean },
  { id: 'ember', label: 'Ember', theme: ember },
  { id: 'terminal', label: 'Terminal', theme: terminal },
];
