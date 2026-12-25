// Every screen root is `position: fixed`, so this adds no height; assistive tech and Lighthouse
// want one <main> per page.

import type { ReactNode } from 'react';

export const PageMain = ({ children }: { children: ReactNode }) => <main>{children}</main>;
