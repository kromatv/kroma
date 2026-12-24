// The frontend module contract. A module package imports its manifest types,
// host context, admin data hooks and event bus from here; the COMPONENTS it
// renders with come from `@kromatv/ui/kit`, the one design system every KROMA
// surface shares.

export { apiErrorText, brandedId, type KromaClient } from '@kromatv/client';
// The SSE client is renamed to avoid colliding with the SDK's own `KromaEvents`
// event-map interface.
export { KromaEvents as KromaEventStream, type ServerEvent } from '@kromatv/client/events';
export { ItemId } from '@kromatv/client/media';
export { type EngineContribution, type ModuleApi, ModuleId } from '@kromatv/client/modules';
export { IndexerId, RequestId } from '@kromatv/client/requests';
export type { MessageKey } from '@kromatv/i18n';
export { useFormat, useLocale } from '@kromatv/ui';
export type { AdminHostValue } from './admin/context';
export { AdminHostProvider, useAdminHost } from './admin/context';
export { DeleteLine } from './admin/delete-line.component';
export { Denied } from './admin/denied.component';
export { AddEngineHost, useAddEngine } from './admin/add-engine';
export type { AddEngineOptions } from './admin/add-engine-dialog.component';
export type { EngineChoice } from './admin/engines.hook';
export {
  useEnabledEngines,
  useModuleEnabled,
  useModuleEnabledCheck,
  useModules,
} from './admin/engines.hook';
export { FieldForm } from './admin/field-form.component';
export { isAnyAdmin, useAsyncAction, useCap, useFetch, usePoll } from './admin/hooks';
export type { ModuleMutation, MutationRoute, QueryRoute, RouteParams } from './admin/module-route';
export { routePath, useModuleMutation, useModuleQuery } from './admin/module-route';
export { ModuleFailed, ModuleLoading, ModuleUnavailable } from './admin/page-states.component';
export { SaveBar } from './admin/save-bar.component';
export { SettingHint, SettingLine, SettingLink } from './admin/setting-line.component';
export { SettingsView } from './admin/settings.component';
export type { EventBus, EventKey } from './bus';
export { createEventBus } from './bus';
export type { KromaEvents, ModuleApiRegistry } from './contracts';
export type { DefinedSlots, DefineModuleOptions, ModuleManifestInput, ModulePage } from './define';
export { defineModule } from './define';
export { depEntries } from './dependency-order';
export type { ModuleFailure } from './module-frame.component';
export { ModuleFrame } from './module-frame.component';
export type { ModuleListing, ModuleRouteMatch } from './module-gating';
export { hiddenModuleIds, moduleRouteAt } from './module-gating';
export type { ModuleContributions, ModuleHostState, ModuleViewer } from './module-host';
export {
  ModuleHostStateProvider,
  moduleContributions,
  NO_MODULE_HOST,
  useModuleHostState,
  useModuleHostValue,
  useModuleRouteMatch,
  useModuleSettingsPanels,
  useVisibleModuleNav,
} from './module-host';
export { resolveModuleIcon } from './module-icons';
export { ModulePageFrame } from './module-page-frame.component';
export { ModuleRouteOutlet } from './module-route-outlet.component';
export { ModuleSettingsPanels } from './module-settings-panels.component';
export { useServerEvents } from './events.hook';
export type { HostApi, HostAuth, HostBase, HostI18n, HostNav, KromaHost } from './host';
export type { HostSource } from './host-base';
export { createHostBase } from './host-base';
export { moduleIconUrl } from './icon';
export type {
  KromaModule,
  ModuleComponentProps,
  NavItem,
  RouteDef,
  SettingsPanel,
  SlotComponents,
  SlotContribution,
  SlotName,
  SlotProps,
  SlotsFilling,
} from './module';
export { pageHref } from './page-href';
export type {
  ModuleNav,
  ModulePanel,
  ModuleRoute,
  ModuleSlotEntry,
  ModuleStatus,
} from './registry';
export { ModuleRegistry } from './registry';
export {
  type CheckedTranslate,
  type ModuleRegister,
  ModuleScope,
  ModuleSharedProvider,
  type ModuleTranslate,
  moduleApiHook,
  useModuleApi,
  useT,
} from './scope';
export type { SharedModule } from './shared';
export {
  HOT_EVENT,
  NATIVE_ENTRY,
  nativeEntryUrl,
  PUBLIC_NAME,
  REMOTE_ENTRY,
  REMOTE_SHARED,
  REMOTE_STYLES,
  remoteEntryUrl,
  remoteSharedUrl,
  SHARED_GLOBAL,
  SHARED_MODULES,
  sharedKey,
  WHOLE_NAMESPACE,
} from './shared';
export type { ModuleDropped } from './settle';
export { settleModules } from './settle';
export { ModuleSlot, ModuleSlotProvider, useSlotEntries } from './slot';
export type {
  ConfigField,
  Contribution,
  Dependencies,
  FeRemote,
  ModuleManifest,
  PointReq,
} from './types';
export type {
  SortColumn,
  TableActionProps,
  TableCellProps,
  TableColumn,
  TableColumnProps,
  TableRootProps,
  TableRowProps,
} from './ui/table.component';
export { TABULAR, Table } from './ui/table.component';
export type {
  PlainColumn,
  SortableColumn,
  SortDirection,
  SortedColumn,
  SortedTable,
  SortedTableOptions,
  TableHeading,
  TableOrder,
  TablePage,
  TableQuery,
} from './use-sorted-table.hook';
export { useSortedTable } from './use-sorted-table.hook';
