import type { KromaClient } from '@kromatv/client';
import type { LanDiscoveryBridge } from '@kromatv/core';
import { type ComponentType, createContext, type ReactNode, useContext } from 'react';
import type { ViewProps, ViewStyle } from 'react-native';

/** A title's own page: a film's or a show's. */
export interface TitleTarget {
  type: 'movie' | 'show';
  id: string;
}

/** What a shell's `PageGutters` is handed: what to draw given a page-wide row's side padding. */
export interface PageGuttersProps {
  children: (gutters: ViewStyle) => ReactNode;
}

/** What only the shell mounting the app knows. `imageUrl` turns a path the
 *  server names an image by into the address to load it from, and gives null
 *  where the shell has no server to reach it on; an address that is already
 *  absolute comes back unchanged.
 *  `client` is the signed-in client, null before anyone has signed in.
 *  `lan` is the device's own DNS-SD browser, on a shell that carries one.
 *  `feedback` answers how a television's sign-in ended with a touch, where the device can.
 *  `TitleLink` is the element a control hands its host to where the browser
 *  follows links: a real anchor to a title's page, to open in a tab or copy.
 *  `openTitle` opens that page from a press, where there is no anchor to follow.
 *  `PageGutters` draws its children told the side padding of a row that runs to
 *  the page's edges: the page's margins on a phone, none where the page pads itself. */
export interface AppPlatform {
  imageUrl: (path: string) => string | null;
  client: KromaClient | null;
  lan?: LanDiscoveryBridge;
  feedback?: (result: 'granted' | 'refused') => void;
  TitleLink: ComponentType<TitleTarget & ViewProps>;
  openTitle: (target: TitleTarget) => void;
  PageGutters: ComponentType<PageGuttersProps>;
}

function unmounted(): never {
  throw new Error('An app screen must be rendered within <AppPlatformContext>');
}

/** Hands the shell's platform to every screen under it. A shell renders one
 *  near its root, with its `AppPlatform` as the value. */
export const AppPlatformContext = createContext<AppPlatform>({
  imageUrl: unmounted,
  get client(): never {
    return unmounted();
  },
  TitleLink: unmounted,
  openTitle: unmounted,
  PageGutters: unmounted,
});

/** The shell's platform. Outside an `AppPlatformContext`, asking it for
 *  anything every shell gives throws. */
export function useAppPlatform(): AppPlatform {
  return useContext(AppPlatformContext);
}
