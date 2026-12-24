/** What the page borrows from the app's own catalogs, so both say it the same way:
 *  the file under a language's folder, then the key. */
export const APP_WORDS = {
  watched: ['content.json', 'content.markWatched'],
  report: ['report.json', 'report.action'],
  play: ['content.json', 'content.play'],
  watch: ['notifications/actions.json', 'notifications.action.watch'],
  notifications: ['notifications.json', 'notifications.title'],
  install: ['admin/modules.json', 'admin.modulesInstall'],
  installed: ['admin/modules.json', 'admin.modulesInstalled'],
  modules: ['admin.json', 'admin.navModules'],
  registries: ['admin/modules.json', 'admin.modulesRegistries'],
  canDo: ['modulePermissions.json', 'modulePermissions.canDo_one'],
  internet: ['modulePermissions.json', 'modulePermissions.lineInternet'],
  toSetting: ['modulePermissions.json', 'modulePermissions.toSetting'],
  database: ['modulePermissions.json', 'modulePermissions.lineDataRead'],
  catalog: ['modulePermissions.json', 'modulePermissions.tableCatalog'],
} as const satisfies Record<string, readonly [file: string, key: string]>;

export type AppWord = keyof typeof APP_WORDS;
