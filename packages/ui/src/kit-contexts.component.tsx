import type { ReactNode } from 'react';
import {
  ControlEngineProvider,
  type useProvidedControlEngine,
} from './lib/control/control-context';
import type { createFocusServices } from './lib/focus/focus-services';
import { FocusServicesProvider } from './lib/focus/focus-services-context';
import { type createInputGate, InputGateProvider } from './lib/input/input-gate';
import { type createInputSource, InputSourceProvider } from './lib/input/input-source';
import { InspectAnchor } from './lib/inspect/inspect-anchor';
import { type KitSettings, KitSettingsContext } from './lib/kit-settings';

export interface KitServices {
  input: ReturnType<typeof createInputSource>;
  gate: ReturnType<typeof createInputGate>;
  focus: ReturnType<typeof createFocusServices>;
  controls: ReturnType<typeof useProvidedControlEngine>;
}

interface KitContextsProps {
  services: KitServices;
  settings: KitSettings;
  children?: ReactNode;
}

/** Hands a root's services and settings down to its tree. */
export function KitContexts({ services, settings, children }: Readonly<KitContextsProps>) {
  const { input, gate, focus, controls } = services;
  return (
    <>
      <InspectAnchor focus={focus.holder} controls={controls} />
      <FocusServicesProvider value={focus}>
        <InputSourceProvider value={input}>
          <InputGateProvider value={gate}>
            <ControlEngineProvider value={controls}>
              <KitSettingsContext value={settings}>{children}</KitSettingsContext>
            </ControlEngineProvider>
          </InputGateProvider>
        </InputSourceProvider>
      </FocusServicesProvider>
    </>
  );
}
