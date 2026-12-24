import {
  type ComponentType,
  createElement,
  type ReactElement,
  type ReactNode,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { FrostBackdropProps } from './components/atoms/frost';
import { KitContexts, type KitServices } from './kit-contexts.component';
import { KitStyleProvider } from './kit-style-provider.component';
import { useProvidedControlEngine } from './lib/control/control-context';
import { createFocusServices } from './lib/focus/focus-services';
import { useFocusServicesParent } from './lib/focus/focus-services-context';
import { createRingLift } from './lib/focus-ring/ring-lift';
import { createFrostHost } from './lib/gl-frost/host';
import { createInputGate, useInputGateParent } from './lib/input/input-gate';
import { createInputSource, useInputSourceParent } from './lib/input/input-source';
import { createMenuKeys } from './lib/keys/menu-keys';
import { type KitConfig, settingsOf } from './lib/kit-config';
import { type KitSettings, useKitSettings } from './lib/kit-settings';
import { createScrollLock } from './lib/overlay/scroll-lock';

export type { FormFactor, KitConfig } from './lib/kit-config';

/** Prepare immutable root configuration. The mounted provider applies it.
 * Pass the result to KitProvider; capability defaults belong to that tree. */
export function configureKit<P extends FrostBackdropProps = FrostBackdropProps>(
  config: Readonly<KitConfig<P>>,
): Readonly<KitConfig<P>> {
  return Object.freeze({ ...config });
}

function useServices({
  pointerShowsFocus,
  remote,
}: Readonly<Omit<KitConfig, 'frost'>>): KitServices {
  const [ownedInput] = useState(() => createInputSource({ pointerShowsFocus }));
  const input = useInputSourceParent() ?? ownedInput;
  const [ownedGate] = useState(createInputGate);
  const gate = useInputGateParent() ?? ownedGate;
  const [ownedFocus] = useState(() => createFocusServices(remote ?? false, gate, input));
  const inheritedFocus = useFocusServicesParent();
  const focus = remote === undefined ? (inheritedFocus ?? ownedFocus) : ownedFocus;
  const controls = useProvidedControlEngine();
  const [ringLift] = useState(createRingLift);
  useEffect(() => input.retain(), [input]);
  useEffect(() => ringLift.retain(), [ringLift]);
  return { input, gate, focus, controls };
}

const createOwned = () => ({
  menuKeys: createMenuKeys(),
  scrollLock: createScrollLock(),
  frostHost: createFrostHost(),
});

function useSettings<P extends FrostBackdropProps>(config: Readonly<KitConfig<P>>): KitSettings {
  const parent = useKitSettings();
  const [owned] = useState(createOwned);
  return useMemo(
    () => ({
      ...settingsOf(config, parent, owned),
      frost: (config.frost ?? parent.frost) as ComponentType<FrostBackdropProps> | null,
    }),
    [config, parent, owned],
  );
}

const EMPTY = Object.freeze({});

/** Supplies root defaults; nested providers inherit unspecified capabilities. */
export function KitProvider<P extends FrostBackdropProps = FrostBackdropProps>({
  config = EMPTY,
  children,
}: {
  config?: Readonly<KitConfig<P>>;
  children?: ReactNode;
}): ReactElement {
  const services = useServices(config);
  const settings = useSettings(config);
  return createElement(
    KitContexts,
    { services, settings },
    createElement(KitStyleProvider, { config }, children),
  );
}
