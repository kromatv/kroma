import { useReducer, useState } from 'react';
import { FIRST_DESIGN, type IconDesign } from '../../design/icon-design';
import { iconSvg } from '../../design/icon-svg';
import { readIcon } from '../../design/read-icon';
import type { Desk } from '../../wire';
import { type SaveState, useAutosave } from './autosave.hook';
import { type Change, historyOf, stepped } from './history';

/** The icon on the desk, and what changes it: the changes that share a `gesture`
 *  undo in one step, until `settle`. */
export interface Studio {
  desk: Desk;
  design: IconDesign;
  save: SaveState;
  change: (next: Change, gesture?: string) => void;
  settle: () => void;
  undo: (() => void) | null;
  redo: (() => void) | null;
}

export function useStudio(desk: Desk): Studio {
  const [opened] = useState(() => readIcon(desk.svg ?? '') ?? FIRST_DESIGN);
  const [history, step] = useReducer(stepped, opened, historyOf);
  const { design, past, future } = history;
  const untouched = design === opened && (desk.svg !== null || future.length === 0);
  const save = useAutosave(untouched ? desk.svg : iconSvg(design, desk.name));
  return {
    desk,
    design,
    save,
    change: (next, gesture) => step({ kind: 'change', next, gesture }),
    settle: () => step({ kind: 'settle' }),
    undo: past.length > 0 ? () => step({ kind: 'undo' }) : null,
    redo: future.length > 0 ? () => step({ kind: 'redo' }) : null,
  };
}
