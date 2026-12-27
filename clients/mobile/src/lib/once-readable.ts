import { AppState } from 'react-native';

const inFront = () => AppState.currentState === 'active';

async function comesInFront(): Promise<void> {
  if (inFront()) {
    return;
  }
  await new Promise<void>((resolve) => {
    const change = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        change.remove();
        resolve();
      }
    });
  });
}

/** What `read` answers, once the phone lets the app read it. An iPhone wakes the
 *  app while it is locked, with its keychain shut, so a read that fails out of
 *  sight is tried again when the app comes on screen. Null when it fails there. */
export async function onceReadable<T>(read: () => Promise<T>): Promise<T | null> {
  const seen = inFront();
  try {
    return await read();
  } catch {
    if (seen) {
      return null;
    }
    await comesInFront();
    return onceReadable(read);
  }
}
