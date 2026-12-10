import {
  Children,
  type ComponentType,
  cloneElement,
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
} from 'react';
import type { ViewProps } from 'react-native';

/** Every address the console links to: its own pages, and the pages of the app
 *  around it that a console page opens. A shell routes each one its own way. */
export type AdminPath =
  | '/'
  | '/account'
  | '/setup'
  | '/movies/$id'
  | '/shows/$id'
  | '/admin'
  | '/admin/ai'
  | '/admin/backup'
  | '/admin/general'
  | '/admin/history'
  | '/admin/import'
  | '/admin/jobs'
  | '/admin/libraries'
  | '/admin/logs'
  | '/admin/modules'
  | '/admin/modules/$id'
  | '/admin/monitoring'
  | '/admin/monitoring/$kind/$tmdbId'
  | '/admin/network'
  | '/admin/notifications'
  | '/admin/performance'
  | '/admin/pipeline'
  | '/admin/reports'
  | '/admin/requests/$id'
  | '/admin/sign-in'
  | '/admin/storage'
  | '/admin/store'
  | '/admin/transcoder'
  | '/admin/updates'
  | '/admin/users';

/** One value of an address's query. */
export type AdminSearchValue = string | number | boolean | null | undefined;

/** Where a console link goes: a path, the values of its `$` segments, and its
 *  query. */
export interface AdminTarget {
  to: AdminPath;
  params?: Readonly<Record<string, string>>;
  search?: Readonly<Record<string, AdminSearchValue>>;
}

/** What only the shell mounting the console knows: how it reaches a target. */
export interface AdminPlatform {
  /** The element a control hands its host to where links are followed by the
   *  browser: a real anchor the user can open in a tab or copy. */
  Link: ComponentType<AdminTarget & ViewProps>;
  /** Opens a target from a press, where a control draws its own pressable and
   *  has no anchor to follow. */
  open: (target: AdminTarget) => void;
}

function unmounted(): never {
  throw new Error('A console page must be rendered within <ConsoleProvider>');
}

/** The shell's services, given by `ConsoleProvider`. Outside it, following a
 *  link throws. */
export const AdminPlatformContext = createContext<AdminPlatform>({
  Link: unmounted,
  open: unmounted,
});

/** The shell's services. */
export function useAdminPlatform(): AdminPlatform {
  return useContext(AdminPlatformContext);
}

type Content = ReactNode | ((state: never) => ReactNode);

interface ControlProps {
  asChild?: boolean;
  onPress?: () => void;
  children?: Content;
}

/** Makes its one child control go to a target on every shell: a link the
 *  browser follows on the web, a press that opens the screen in an app.
 *  `onFollow` runs before a press opens it, so a dialog holding the link can
 *  close behind it. */
export function AdminLink({
  children,
  onFollow,
  ...target
}: Readonly<AdminTarget & { children: ReactElement<ControlProps>; onFollow?: () => void }>) {
  const { Link, open } = useAdminPlatform();
  const follow = () => {
    onFollow?.();
    open(target);
  };
  const control = Children.only(children);
  const content = control.props.children;
  const host =
    typeof content === 'function' ? (
      (state: never) => <Link {...target}>{content(state)}</Link>
    ) : (
      <Link {...target}>{content}</Link>
    );
  return cloneElement(control, { asChild: true, onPress: follow, children: host });
}
