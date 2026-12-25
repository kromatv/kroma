// `expo-notifications` throws at import when the binary lacks its native module, hence the guard.
// `require`, not `import()`: Metro makes a dynamic import a fetch that throws `Expected
// HMRClient.setup() call at startup` in a dev build.

type NotificationsModule = typeof import('expo-notifications');

function load(): NotificationsModule | null {
  try {
    return require('expo-notifications');
  } catch {
    return null;
  }
}

const notifications = load();

/** The notifications module, or `null` when this build has no native support. */
export function push(): NotificationsModule | null {
  return notifications;
}
