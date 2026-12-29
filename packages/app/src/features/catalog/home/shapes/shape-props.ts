import type { ReactNode } from 'react';
import type { ShapedSection } from '../row-entry';

/** What a shape is handed: its section, and the heading its shell draws over any row. `renderHeading` takes a
 *  line of the shape's own, said under the title in place of the section's reason. */
export interface ShapeProps extends ShapedSection {
  renderHeading: (line?: string) => ReactNode;
}
