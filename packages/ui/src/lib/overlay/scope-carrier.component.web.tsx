import type { ReactNode } from 'react';
import { useScopeMarks } from '#ui/core/scope-marks';
import { WindowZoom } from '#ui/lib/layout/window-zoom.component';
import { FrostGround } from '#ui/lib/surface/frost-ground.component';

const CONTENTS = { display: 'contents' } as const;

/**
 * Re-stamps the nearest styling root's marks around content that renders
 * outside that root's element: a portal under `<body>`, a `<Modal>`'s own
 * container. Without it the content reads the document's ground and the
 * base breakpoint, whatever its root says. The window's zoom is laid on again
 * inside it, as a native modal needs, and the frost its trigger sits on stays
 * behind: the content is over the page.
 */
export function ScopeCarrier({ children }: Readonly<{ children: ReactNode }>) {
  const marks = useScopeMarks();
  const content = (
    <FrostGround value={false}>
      <WindowZoom>{children}</WindowZoom>
    </FrostGround>
  );
  if (!marks) {
    return content;
  }
  return (
    <div style={CONTENTS} {...marks}>
      {content}
    </div>
  );
}
