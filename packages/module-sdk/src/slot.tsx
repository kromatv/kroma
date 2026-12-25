// The core cannot name a module, so a page draws a name and whichever enabled module claims it
// fills it. The names and their props are in `./module`'s `SlotProps`.

import { createContext, type ReactNode, useContext, useSyncExternalStore } from 'react';
import { useModuleEnabledCheck, usePlaceArrangement } from './admin/engines.hook';
import { SlotFailed } from './admin/page-states.component';
import { type ModuleFailure, ModuleFrame } from './module-frame.component';
import type { SlotName, SlotProps } from './module';
import type { ModuleRegistry, ModuleSlotEntry } from './registry';

const SlotRegistryContext = createContext<ModuleRegistry | null>(null);

/** Hands the shell's registry to every `<ModuleSlot>` below it. Mounted once,
 *  beside `<AdminHostProvider>`. Without it a slot renders its fallback, which
 *  is what a shell that contributes no modules should show anyway. */
export function ModuleSlotProvider({
  registry,
  children,
}: Readonly<{ registry: ModuleRegistry | null; children: ReactNode }>) {
  return <SlotRegistryContext.Provider value={registry}>{children}</SlotRegistryContext.Provider>;
}

const NO_ENTRIES: ModuleSlotEntry[] = [];
const subscribeNever = () => () => {};

/** What is registered for `slot`, before the enabled check. Follows the registry,
 *  so a module that registers after the slot first rendered still fills it. */
export function useSlotEntries(slot: SlotName): ModuleSlotEntry[] {
  const registry = useContext(SlotRegistryContext);
  const read = () => registry?.slotsFor(slot) ?? NO_ENTRIES;
  return useSyncExternalStore(registry?.subscribe ?? subscribeNever, read, read);
}

function useShownEntries(slot: SlotName): ModuleSlotEntry[] {
  const registered = useSlotEntries(slot);
  const isEnabled = useModuleEnabledCheck();
  return usePlaceArrangement(slot)(registered.filter((entry) => isEnabled(entry.moduleId)));
}

type ModuleSlotProps<Name extends SlotName> = {
  name: Name;
  /** Shown when no enabled module fills the slot. */
  fallback?: ReactNode;
  /** Shown in place of one module's part while its code loads. */
  placeholder?: ReactNode;
} & SlotProps[Name];

/**
 * Render whatever enabled modules contribute to `name`, in their declared order
 * unless the admin arranged the place, less what a module they hid there adds.
 *
 * ```tsx
 * <ModuleSlot
 *   name="requests.detail"
 *   requestId={req.id}
 *   kind={req.kind}
 *   title={req.title}
 *   canGrab={canModerate}
 *   fallback={<NoAcquisitionModule />}
 * />
 * ```
 */
export function ModuleSlot<Name extends SlotName>({
  name,
  fallback = null,
  placeholder = null,
  ...props
}: Readonly<ModuleSlotProps<Name>>) {
  const entries = useShownEntries(name);
  if (entries.length === 0) {
    return <>{fallback}</>;
  }
  return (
    <>
      {entries.map((entry) => {
        const Component = entry.component as (p: Record<string, unknown>) => ReactNode;
        return (
          <ModuleFrame
            key={`${entry.moduleId}:${entry.slot}`}
            moduleId={entry.moduleId}
            loading={placeholder}
            failure={slotFailure}
          >
            <Component {...props} />
          </ModuleFrame>
        );
      })}
    </>
  );
}

function slotFailure({ retry }: ModuleFailure): ReactNode {
  return <SlotFailed retry={retry} />;
}
