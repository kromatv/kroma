import type { ReactNode } from 'react';
import { styles, useStyles } from '#ui/core';
import { FocusScope } from '../focus/focus-scope.component';

export interface FocusHold {
  /** The surface was opened from a screen the remote drives, so it mounts a
   *  navigator of its own. */
  trapped: boolean;
  /** That navigator mounts its own remote: a `<Modal>` is a view controller of
   *  its own, where the screen's can go quiet. */
  bridge: boolean;
}

/** Keeps the remote inside a surface that was opened from a screen it drives. */
export function HeldFocus({
  trapped,
  bridge,
  children,
}: Readonly<FocusHold & { children: ReactNode }>) {
  const s = useStyles(sDefinition);
  if (!trapped) {
    return children;
  }
  return (
    <FocusScope style={s.fill} bridge={bridge}>
      {children}
    </FocusScope>
  );
}

const sDefinition = styles({ fill: { flex: true } });
