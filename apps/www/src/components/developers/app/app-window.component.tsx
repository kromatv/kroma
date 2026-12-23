import { IconBell } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Lockup } from '#site/components/lockup.component';
import { appWords } from '#site/lib/developers/example';

export interface AppWindowProps {
  /** Whether something waits behind the bell. */
  isRinging: boolean;
  onBell: () => void;
  /** What the app says at the bottom of the window, for a moment. */
  said?: string;
  children: ReactNode;
}

/** KROMA as a module's author sees it, with one page of it open. */
export function AppWindow({ isRinging, onBell, said, children }: Readonly<AppWindowProps>) {
  return (
    <div className="dev-app">
      <div className="dev-app-bar">
        <Lockup className="h-4" />
        <button
          type="button"
          onClick={onBell}
          aria-label={appWords('notifications')}
          className={isRinging ? 'dev-app-bell dev-app-bell-rings' : 'dev-app-bell'}
        >
          <IconBell size={20} stroke={1.75} aria-hidden />
        </button>
      </div>
      <div className="dev-app-page">{children}</div>
      <p role="status" className={said ? 'dev-app-said dev-app-said-now' : 'dev-app-said'}>
        {said}
      </p>
    </div>
  );
}
