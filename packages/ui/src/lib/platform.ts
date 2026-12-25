// A literal the bundler can prune on, where `Platform.OS` is a runtime read that ships both arms
// everywhere. A fork that needs an import the other platform cannot carry stays a `.web.*` twin.

/** True on the browser targets (Vite: web, Tizen, webOS, desktop, workbench),
 *  false under Metro (Apple TV, Android TV, iOS, Android). */
export const WEB = false;
