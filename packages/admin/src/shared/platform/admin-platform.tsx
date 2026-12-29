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

/** Every address the console links to: its own pages, the pages of the app
 *  around it that a console page opens, and a module's page under `/$` or
 *  `/admin/$`, its path in the `_splat` param. A shell routes each one its own
 *  way. */
export type AdminPath =
  | '/'
  | '/$'
  | '/account'
  | '/setup'
  | '/movies/$id'
  | '/shows/$id'
  | '/discover/$type/$tmdbId'
  | '/admin'
  | '/admin/$'
  | '/admin/ai'
  | '/admin/backup'
  | '/admin/features'
  | '/admin/general'
  | '/admin/history'
  | '/admin/home'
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

/** A console link as a menu marks it: its target, and whether only the target
 *  itself counts as being on it, rather than any page under it too. */
export interface CurrentLink extends AdminTarget {
  exact?: boolean;
}

/** What a shell's `Current` is handed: the link to judge, and what to draw
 *  once it knows whether the page being shown is that link's. */
export interface CurrentProps {
  link: CurrentLink;
  children: (current: boolean) => ReactNode;
}

/** How a shell hands a link to the person reading the console. */
export interface LinkHandOver {
  /** What the control says it does: put the link on the clipboard, or open the
   *  system's share sheet with it. */
  kind: 'copy' | 'share';
  /** Hands `text` over. Resolves to whether it went. */
  run: (text: string) => Promise<boolean>;
}

/** A file the person picked on their device: its name and its bytes. */
export interface PickedFile {
  name: string;
  data: Blob;
}

/** What a page tells the shell while it holds changes not saved yet. */
export interface LeaveGuardProps {
  unsaved: boolean;
  /** Asks the person whether to leave anyway. Resolves true to let them go. */
  ask: () => Promise<boolean>;
}

/** What a module's own page hands the shell to draw the settings panels the
 *  module brings: its id, and the heading to draw above them when there are
 *  any. */
export interface ModulePanelsProps {
  moduleId: string;
  heading: ReactNode;
}

/** What only the shell mounting the console knows: how it reaches a target,
 *  which page it is showing, how it hands a link over, the address its server
 *  is reached at, how it reads and writes the person's files, how it holds a
 *  page that has changes not saved yet, what it draws of the modules' own
 *  frontends, and whether it draws a page's way back itself. */
export interface AdminPlatform {
  /** The element a control hands its host to where links are followed by the
   *  browser: a real anchor the user can open in a tab or copy. */
  Link: ComponentType<AdminTarget & ViewProps>;
  /** Opens a target from a press, where a control draws its own pressable and
   *  has no anchor to follow. */
  open: (target: AdminTarget) => void;
  /** Opens a page of another site: a new tab on the web, the in-app browser
   *  in an app. */
  openPage: (url: string) => void;
  /** Draws its children told whether the page being shown is `link`'s, or
   *  one under it unless `exact`. */
  Current: ComponentType<CurrentProps>;
  handOver: LinkHandOver;
  /** Where a link the console builds for someone else starts: the address
   *  people reach this server at. */
  origin: string;
  /** Asks the person for one image from their device: the file chooser on the
   *  web, the photo library in an app. Resolves null when they choose none. */
  pickImage: () => Promise<Blob | null>;
  /** Asks the person for one file of `kinds`, written as a file input's
   *  `accept`: extensions and MIME types. Resolves null when they choose none. */
  pickFile: (kinds: readonly string[]) => Promise<PickedFile | null>;
  /** Keeps `data` on the person's device as `name`: a download on the web, a
   *  folder they choose in an app. Resolves false when they choose none. */
  saveFile: (data: Blob, name: string) => Promise<boolean>;
  /** Rendered by a page: while `unsaved`, a person leaving the page is held
   *  on it until `ask` lets them go. */
  LeaveGuard: ComponentType<LeaveGuardProps>;
  /** Picks up what an install, an update, a switch or an uninstall changed in
   *  the modules the shell draws: their frontends on the web. Resolves at
   *  once in a shell that draws none. */
  refreshModules: () => Promise<void>;
  /** The settings panels a module brings in its own frontend, or nothing in a
   *  shell that draws none. */
  ModulePanels: ComponentType<ModulePanelsProps>;
  /** Set where the shell draws the way back of a page under another in its
   *  own bar, named after where it leads: that page then draws none. */
  drawsBack?: boolean;
}

function unmounted(): never {
  throw new Error('A console page must be rendered within <ConsoleProvider>');
}

/** The shell's services, given by `ConsoleProvider`. Outside it, following a
 *  link or handing one over throws. */
export const AdminPlatformContext = createContext<AdminPlatform>({
  Link: unmounted,
  open: unmounted,
  openPage: unmounted,
  Current: unmounted,
  handOver: { kind: 'copy', run: unmounted },
  origin: '',
  pickImage: unmounted,
  pickFile: unmounted,
  saveFile: unmounted,
  LeaveGuard: unmounted,
  refreshModules: unmounted,
  ModulePanels: unmounted,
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

interface AdminLinkProps extends AdminTarget {
  children: ReactElement<ControlProps>;
  onFollow?: () => void;
  onOpen?: () => void;
}

/** Makes its one child control go to a target on every shell: a link the
 *  browser follows on the web, a press that opens the screen in an app.
 *  `onFollow` runs before a press opens it, so a dialog holding the link can
 *  close behind it. `onOpen` replaces the press's opening, for a page that
 *  shows the target in place. */
export function AdminLink({ children, onFollow, onOpen, ...target }: Readonly<AdminLinkProps>) {
  const { Link, open } = useAdminPlatform();
  const follow = () => {
    onFollow?.();
    if (onOpen) {
      onOpen();
    } else {
      open(target);
    }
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
