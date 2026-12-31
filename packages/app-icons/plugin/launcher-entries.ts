import type { AndroidConfig } from 'expo/config-plugins';

type Application = AndroidConfig.Manifest.ManifestApplication;
type IntentFilter = AndroidConfig.Manifest.ManifestIntentFilter;
type Activity = AndroidConfig.Manifest.ManifestActivity;
type Entry = AndroidConfig.Manifest.ManifestActivityAlias;

interface EntryAttributes extends NonNullable<Entry['$']> {
  'android:roundIcon'?: string;
  'android:banner'?: string;
}

interface ActivityAttributes extends NonNullable<Activity['$']> {
  'android:relinquishTaskIdentity'?: string;
}

interface OtherIcon {
  icon: string;
  /** The mipmap a launcher draws. */
  picture: string;
  /** The drawable a television's launcher draws in its place. */
  banner?: string;
}

const GENERATED = '.MainActivity';
const RENAMED = '.AppActivity';
const LAUNCHERS = new Set([
  'android.intent.category.LAUNCHER',
  'android.intent.category.LEANBACK_LAUNCHER',
]);

/** `source`, the main activity Expo generates, under the name that leaves
 * `MainActivity` to the launcher entry: a shortcut on a Home Screen holds that
 * name, and is gone after an update that drops it. */
export function renamedActivity(source: string): string {
  const renamed = source.replace(/\bclass MainActivity\b/, 'class AppActivity');
  if (renamed === source) {
    throw new Error('app icons: MainActivity.kt declares no MainActivity to rename.');
  }
  return renamed;
}

const opensFromLauncher = ({ category }: IntentFilter) =>
  category?.some(({ $ }) => LAUNCHERS.has($['android:name']));

const iconName = (icon: string) => ({
  $: { 'android:name': 'tv.kroma.APP_ICON', 'android:value': icon },
});

const isOpenedByLauncher = ({ $, 'intent-filter': filters }: Activity) =>
  $['android:name'] === GENERATED && filters?.some(opensFromLauncher);

function otherAttributes({ icon, picture, banner }: OtherIcon): EntryAttributes {
  return {
    'android:name': `.icon.${icon}`,
    'android:targetActivity': RENAMED,
    'android:exported': 'true',
    'android:enabled': 'false',
    'android:icon': `@mipmap/${picture}`,
    'android:roundIcon': `@mipmap/${picture}`,
    ...(banner ? { 'android:banner': `@drawable/${banner}` } : {}),
  };
}

const appAttributes = (generated: Activity['$']): ActivityAttributes => ({
  ...generated,
  'android:name': RENAMED,
  'android:relinquishTaskIdentity': 'true',
});

/** Moves what opens the app from a launcher out of its activity, into one entry
 * per icon: the first keeps the name and the icon the app always had, the
 * `others` wait to be turned on. */
export function addLauncherEntries(application: Application, others: readonly OtherIcon[]): void {
  const main = application.activity?.find(isOpenedByLauncher);
  if (!main?.['intent-filter']) {
    throw new Error(`app icons: the manifest has no ${GENERATED} a launcher opens.`);
  }
  const filters = main['intent-filter'].filter(opensFromLauncher);
  main.$ = appAttributes(main.$);
  main['intent-filter'] = main['intent-filter'].filter((filter) => !opensFromLauncher(filter));
  application['activity-alias'] = [
    {
      $: {
        'android:name': GENERATED,
        'android:targetActivity': RENAMED,
        'android:exported': 'true',
      },
      'intent-filter': filters,
      'meta-data': [iconName('default')],
    },
    ...others.map((other) => ({
      $: otherAttributes(other),
      'intent-filter': filters,
      'meta-data': [iconName(other.icon)],
    })),
  ];
}
