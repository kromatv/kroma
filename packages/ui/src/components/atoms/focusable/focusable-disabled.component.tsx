import type { ReactNode } from 'react';
import { platformRole } from '#ui/lib/a11y/control-role';
import { StillHost } from '#ui/lib/press/control-platform';
import { drawnBy } from './focusable-content';
import type { ControlAt } from './use-control.hook';

function DisabledForm({ at }: Readonly<{ at: ControlAt }>): ReactNode {
  const { focused } = at.focus;
  const { role, a11yState, label, onLayout } = at.host;
  const { animated, paint } = at.look;
  return (
    <StillHost
      accessibilityRole={platformRole(role)}
      {...a11yState}
      accessibilityLabel={label}
      onLayout={onLayout}
      style={[paint.dressed, focused ? paint.focusedStyle : null, paint.disabledStyle, animated]}
    >
      {drawnBy(at, { focused, pressed: false })}
    </StillHost>
  );
}

export { DisabledForm };
