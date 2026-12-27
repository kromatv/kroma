import * as FileSystem from 'expo-file-system/legacy';

/** Saves a small file that goes with a film. The app asks for it itself, at full
 *  speed. When that fails, as it does once the phone suspends the app, the system
 *  fetches it instead: far slower on an iPhone, but it needs no app. */
export async function takeSmallFile(url: string, path: string): Promise<void> {
  const { FOREGROUND, BACKGROUND } = FileSystem.FileSystemSessionType;
  try {
    await FileSystem.downloadAsync(url, path, { sessionType: FOREGROUND });
  } catch {
    await FileSystem.downloadAsync(url, path, { sessionType: BACKGROUND });
  }
}
