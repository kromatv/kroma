import { type AdminSearchValue, targetHref } from '@kromatv/admin';
import { createContext, type ReactNode, useCallback, useContext } from 'react';
import { Pressable } from 'react-native';

/** Where a module's page asks to go, as the web's router takes it. */
export interface RouterTarget {
  to: string;
  params?: Readonly<Record<string, string>>;
  search?: Readonly<Record<string, AdminSearchValue>>;
}

const FollowPath = createContext<(path: string) => void>(() => undefined);

/** How the app follows an address of the web app, for the router stand-ins
 *  below it. */
export const PathFollower = FollowPath.Provider;

/** How the app follows an address of the web app here: its screen, a module's
 *  page, or the server's web page. */
export function usePathFollower(): (path: string) => void {
  return useContext(FollowPath);
}

/** The web router's `useNavigate`, in the app: the returned function follows
 *  the address its target names. */
export function useNavigate(): (target: RouterTarget) => Promise<void> {
  const follow = usePathFollower();
  return useCallback(
    (target: RouterTarget) => {
      follow(targetHref(target));
      return Promise.resolve();
    },
    [follow],
  );
}

/** The web router's `Link`, in the app: its children, pressed to follow the
 *  address it names. */
export function Link({ children, ...target }: Readonly<RouterTarget & { children?: ReactNode }>) {
  const navigate = useNavigate();
  return (
    <Pressable role="link" onPress={() => void navigate(target)}>
      {children}
    </Pressable>
  );
}

/** What a module bundle reads as `@tanstack/react-router` in the app. Any
 *  other name it reads there is undefined. */
export const ROUTER_STAND_IN = { useNavigate, Link };
