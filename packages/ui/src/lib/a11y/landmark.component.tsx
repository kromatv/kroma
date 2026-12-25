// No landmark on native: `<main>` is a DOM element, and drawing it there is a crash, not a no-op.

import type { ReactNode } from 'react';

export const PageMain = ({ children }: { children: ReactNode }) => <>{children}</>;
