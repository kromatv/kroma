import { createContext, use } from 'react';

/** How much of its line a console control may take: `tight` on a phone's
 *  toolbar that also holds a search field, where a control keeps to its glyph,
 *  `header` at the end of a page's title, and `roomy` everywhere else. */
export type ToolbarRoom = 'roomy' | 'tight' | 'header';

/** What a `ConsoleToolbar` tells the controls on its line. */
export const ToolbarRoomContext = createContext<ToolbarRoom>('roomy');

/** The room the nearest `ConsoleToolbar` leaves a control. */
export function useToolbarRoom(): ToolbarRoom {
  return use(ToolbarRoomContext);
}
