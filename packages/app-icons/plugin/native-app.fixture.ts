import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileModsAsync } from 'expo/config-plugins';
import type { AppIconsOptions } from './with-app-icons.ts';
import { withAppIcons } from './with-app-icons.ts';

const PROJECT = fileURLToPath(new URL('fixtures/app.pbxproj', import.meta.url));

const INFO_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict></dict></plist>
`;

const MANIFEST = `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:name=".MainApplication">
    <activity android:name=".MainActivity" android:exported="true">
      <intent-filter>
        <action android:name="android.intent.action.MAIN"/>
        <category android:name="android.intent.category.LAUNCHER"/>
      </intent-filter>
      <intent-filter>
        <action android:name="android.intent.action.VIEW"/>
        <data android:scheme="kroma"/>
      </intent-filter>
    </activity>
  </application>
</manifest>
`;

const FILES = {
  'ios/KROMA/AppDelegate.swift': 'class AppDelegate: ExpoAppDelegate {}\n',
  'ios/KROMA/Info.plist': INFO_PLIST,
  'android/app/src/main/AndroidManifest.xml': MANIFEST,
  'android/app/src/main/res/values/strings.xml': '<resources></resources>\n',
  'android/app/src/main/java/tv/kroma/app/MainActivity.kt':
    'package tv.kroma.app\n\nclass MainActivity : ReactActivity() {\n}\n',
};

function write(path: string, contents: string): void {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, contents);
}

/** The folder of an app Expo has just generated. */
export function nativeApp(): string {
  const root = mkdtempSync(join(tmpdir(), 'kroma-app-icons-'));
  for (const [path, contents] of Object.entries(FILES)) {
    write(join(root, path), contents);
  }
  mkdirSync(join(root, 'ios', 'KROMA.xcodeproj'));
  copyFileSync(PROJECT, join(root, 'ios', 'KROMA.xcodeproj', 'project.pbxproj'));
  return root;
}

/** Generates one platform of an app with its icons, and gives the folder. */
export async function prebuilt(
  platform: 'ios' | 'android',
  formFactor: AppIconsOptions['formFactor'],
  root = nativeApp(),
): Promise<string> {
  const config = { name: 'KROMA', slug: 'kroma', ios: { bundleIdentifier: 'tv.kroma.app' } };
  await compileModsAsync(withAppIcons(config, { formFactor }), {
    projectRoot: root,
    platforms: [platform],
  });
  return root;
}
