export type { AdminNavGroup, AdminNavItem, AdminNavSection } from './app/admin-nav';
export { ADMIN_HOME, adminNavSections, NAV_GROUPS } from './app/admin-nav';
export type {
  AdminPath,
  AdminPlatform,
  AdminSearchValue,
  AdminTarget,
  CurrentLink,
  CurrentProps,
  LeaveGuardProps,
  LinkHandOver,
  ModulePanelsProps,
  PickedFile,
} from './shared/platform/admin-platform';
export {
  AdminLink,
  AdminPlatformContext,
  useAdminPlatform,
} from './shared/platform/admin-platform';
export { modulePageTarget, pathShows, targetHref } from './shared/platform/admin-target';
export { AiScreen } from './features/ai/ai.component';
export { BackupScreen } from './features/backup/backup.component';
export type { ConsoleProviderProps } from './app/console-provider.component';
export { ConsoleMenu } from './app/console-menu.component';
export { ConsoleModalHosts, ConsoleProvider } from './app/console-provider.component';
export { DashboardScreen } from './features/dashboard/dashboard.component';
export { FolderField, FolderListEditor } from './shared/folders/folder-field.component';
export { FolderPicker } from './shared/folders/folder-picker.component';
export { folderName } from './shared/folders/folder-name';
export { HomePageScreen } from './features/home-page/home-page.component';
export { HistoryScreen } from './features/history/history.component';
export { ImportScreen } from './features/import/import.component';
export { ImportSession } from './features/import/import-session.component';
export { ImportStep } from './features/import/import-step.component';
export { InvitationMailDialog } from './features/users/invitation-mail.component';
export { invitationLink } from './features/users/invitation-link';
export { JobsScreen } from './features/jobs/jobs.component';
export { LibrariesScreen } from './features/libraries/libraries.component';
export { LogLines } from './shared/logs/log-lines.component';
export { LogsScreen } from './features/logs/logs.component';
export type { AdminModule, ModuleOrigin } from './shared/module-api/module-api';
export {
  canUpdate,
  createAdminApi,
  declaresNothing,
  message,
  UninstallConflictError,
} from './shared/module-api/module-api';
export { ModuleDetailScreen } from './features/modules/module-detail.component';
export { ErrorBox, PlanBody, planSubtitle } from './shared/module-permissions/module-install-plan';
export type {
  PermissionGroup,
  PermissionSource,
} from './shared/module-permissions/module-permissions';
export { permissionGroups, tileGroups } from './shared/module-permissions/module-permissions';
export { ConsentSummary } from './shared/module-permissions/module-permissions-consent.component';
export { declaredSource } from './shared/module-permissions/module-permissions-declared';
export { PermissionsSheet } from './shared/module-permissions/module-permissions-sheet.component';
export {
  consentOf,
  fromOfficialRegistry,
  installedSource,
} from './shared/module-permissions/module-permissions-sources';
export { ModuleVerdict } from './shared/module-permissions/module-permissions-verdict.component';
export {
  ACCESS_TAG,
  CATEGORY_VIEW,
  GLYPH_SIZE,
} from './shared/module-permissions/module-permissions-view';
export { listOf } from './shared/module-permissions/module-permissions-words';
export type { ModulePlace, PlaceWords } from './shared/module-permissions/module-places';
export {
  modulePlaces,
  nameAmong,
  orderedPlaces,
  placeKeys,
} from './shared/module-permissions/module-places';
export {
  ConsentPlaces,
  DetailPlaces,
} from './shared/module-permissions/module-places-section.component';
export { DeliveryLog } from './features/notifications/delivery-log.component';
export { ModulesScreen } from './features/modules/modules.component';
export { NetworkScreen } from './features/network/network.component';
export { NetworkDestinations } from './shared/network/network-destinations.component';
export { FlowTable } from './shared/network/network-flow-table.component';
export type { NetworkTab } from './features/network/network-tabs';
export { NETWORK_TABS } from './features/network/network-tabs';
export type { LinkFor } from './features/notifications/notification-buttons.component';
export { NotificationRow } from './features/notifications/notification-row.component';
export { NotificationsScreen } from './features/notifications/notifications.component';
export { accessLabel, LibraryVisibility } from './shared/access/library-visibility.component';
export type { HistorySearch } from './features/history/history-query';
export { validateHistorySearch } from './features/history/history-query';
export { LibraryHubScreen } from './app/library-hub.component';
export type { LibrarySearch, LibraryTab } from './app/library-search';
export {
  LIBRARY_TABS,
  libraryParamsOf,
  LibrarySearchParams,
  librarySearchOf,
} from './app/library-search';
export { LibraryState } from './shared/monitoring/monitoring-index-model';
export { MonitoringDetailScreen } from './features/monitoring/monitoring-detail.component';
export type { MonitoringTitle } from './features/monitoring/monitoring-title-address';
export { monitoringTitleOf } from './features/monitoring/monitoring-title-address';
export { Pill, PillDot } from './shared/pills/pill.component';
export { PerformanceScreen } from './features/performance/performance.component';
export type { PerfSearch, PerfTab } from './features/performance/performance-tabs';
export { PERF_TABS, PERF_WINDOWS } from './features/performance/performance-tabs';
export { PipelineScreen } from './features/pipeline/pipeline.component';
export { RealtimeBadge } from './shared/page/realtime-badge.component';
export { RequestDetailScreen } from './features/requests/request-detail.component';
export { requestStatusMeta, seasonsSummary } from './features/requests/request-status';
export { RequestStatusChip } from './features/requests/request-status-chip.component';
export {
  GeneralSettingsScreen,
  TranscoderSettingsScreen,
} from './features/settings/settings-screens.component';
export type { SetupLineTarget } from './features/setup/setup-checklist.component';
export { SetupChecklist } from './features/setup/setup-checklist.component';
export type { TestOutcome } from './features/sign-in/sign-in-draft.hook';
export { MoveButtons } from './shared/sign-in/sign-in-methods.component';
export type { SignInPreviewProps } from './features/sign-in/sign-in-preview.component';
export type { SignInScreenProps } from './features/sign-in/sign-in.component';
export { SignInScreen } from './features/sign-in/sign-in.component';
export { ReportsScreen } from './features/reports/reports.component';
export { SectionLabel } from './shared/page/section-label.component';
export { shortPath } from './features/import/short-path';
export type { Stat } from './shared/stats/stat-grid.component';
export { StatGrid } from './shared/stats/stat-grid.component';
export { StepFailure } from './features/import/step-failure.component';
export { StorageScreen } from './features/storage/storage.component';
export type { AdminCtx } from './shared/platform/shell-context';
export { AdminContext, useAdmin } from './shared/platform/shell-context';
export { PermPicker, usePermissionSet } from './shared/access/users-permissions';
export { FeaturesScreen } from './features/feature-flags/feature-flags.component';
export { UpdatesScreen } from './features/updates/updates.component';
export { UsersScreen } from './features/users/users.component';
export type { BackupRefusal } from './features/backup/use-backup-schedule.hook';
export { useBackupSchedule } from './features/backup/use-backup-schedule.hook';
export { SETUP_STATE_QUERY } from './features/setup/use-setup-checklist.hook';
export { UpcomingList } from './features/requests/upcoming-list.component';
