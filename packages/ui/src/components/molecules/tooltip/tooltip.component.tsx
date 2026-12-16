import { DomOnly } from '#ui/lib/dom/dom-only.component';
import { TooltipBubble } from './tooltip-bubble.component';
import type { TooltipProps } from './tooltip-props';

/** A short label beside its child on hover or keyboard focus, over it unless `side` says otherwise; where there is no pointer the child renders untouched. */
function Tooltip({ children, ...props }: Readonly<TooltipProps>) {
  return (
    <DomOnly fallback={children}>
      <TooltipBubble {...props}>{children}</TooltipBubble>
    </DomOnly>
  );
}

export type { TooltipProps };
export { Tooltip };
