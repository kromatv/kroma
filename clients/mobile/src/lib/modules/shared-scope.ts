import * as Client from '@kromatv/client';
import * as ClientQuery from '@kromatv/client/query';
import * as Core from '@kromatv/core';
import * as CoreReact from '@kromatv/core/react';
import * as I18n from '@kromatv/i18n';
import * as I18nReact from '@kromatv/i18n/react';
import * as ModuleSdk from '@kromatv/module-sdk';
import type { SharedModule } from '@kromatv/module-sdk';
import * as Ui from '@kromatv/ui';
import * as Kit from '@kromatv/ui/kit';
import * as Tokens from '@kromatv/ui/tokens';
import * as ReactQuery from '@tanstack/react-query';
import * as React from 'react';
import * as ReactCall from 'react-call';
import * as ReactNative from 'react-native';
import * as JsxDevRuntime from 'react/jsx-dev-runtime';
import * as JsxRuntime from 'react/jsx-runtime';
import { ROUTER_STAND_IN } from './router-stand-in';

const CLIENT_DOMAIN = '@kromatv/client/';

const PACKAGES: Record<SharedModule, unknown> = {
  react: React,
  'react/jsx-runtime': JsxRuntime,
  'react/jsx-dev-runtime': JsxDevRuntime,
  'react-dom': undefined,
  'react-native': ReactNative,
  '@kromatv/module-sdk': ModuleSdk,
  '@kromatv/ui': Ui,
  '@kromatv/ui/kit': Kit,
  '@kromatv/ui/tokens': Tokens,
  '@kromatv/core': Core,
  '@kromatv/core/react': CoreReact,
  '@kromatv/client': Client,
  '@kromatv/client/query': ClientQuery,
  '@kromatv/i18n': I18n,
  '@kromatv/i18n/react': I18nReact,
  '@tanstack/react-query': ReactQuery,
  '@tanstack/react-router': ROUTER_STAND_IN,
  'react-call': ReactCall,
};

/** Every module a native module bundle reads from the app, by the specifier
 *  its source imported: the app's own copy of each shared package, one entry
 *  per client domain, and stand-ins for the web's router. `react-dom` has none,
 *  so a bundle reading it fails at that read. */
export function nativeSharedScope(): Record<string, unknown> {
  const domains = Object.entries(Client.domainModules).map(
    ([domain, namespace]) => [`${CLIENT_DOMAIN}${domain}`, namespace] as const,
  );
  return { ...PACKAGES, ...Object.fromEntries(domains) };
}
