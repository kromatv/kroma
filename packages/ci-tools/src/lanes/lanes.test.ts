import { describe, expect, it } from 'vitest';
import { forPush, LANE_NAMES, matchLanes } from './lanes';

const only = (...on: string[]) =>
  Object.fromEntries(LANE_NAMES.map((name) => [name, on.includes(name)]));

describe('matchLanes', () => {
  it('puts a docs-only change in no lane at all', () => {
    expect(matchLanes(['README.md', 'docs/tv-pairing.md', '.claude/CLAUDE.md'])).toEqual(only());
  });

  it('rebuilds the Synology package for a release note, which the server embeds', () => {
    expect(matchLanes(['releases/0.1.39/en.md'])).toEqual(only('synology'));
  });

  it('puts a server change in the rust and synology lanes only', () => {
    expect(matchLanes(['server/src/main.rs'])).toEqual(only('code', 'rust', 'synology'));
  });

  it('puts a module server change in rust and synology, and its pages in the fleet and synology', () => {
    expect(matchLanes(['modules/tv.kroma.vpn/server/src/lib.rs'])).toEqual(
      only('code', 'rust', 'synology'),
    );
    expect(matchLanes(['modules/tv.kroma.vpn/ui/src/module.ts'])).toEqual(
      only('code', 'js', 'fleet', 'synology'),
    );
  });

  it.each([
    'server/scripts/update.test.ts',
    'modules/tv.kroma.vpn/ui/src/form.test.tsx',
    'clients/tv-native/modules/vlc-player/player.test.ts',
    'packages/cli/src/cargo.test.ts',
    'packages/cli/src/commands/point.fixture.ts',
    'packages/ci-tools/src/lanes/lanes.test.ts',
    'packages/ci-tools/src/shell.fixture.ts',
  ])('builds nothing for %s, which only the tests read', (file) => {
    expect(matchLanes([file])).toEqual(only('code', 'js'));
  });

  it('keeps the Android compile for the native TV project alone', () => {
    expect(matchLanes(['packages/tv/src/features/home.tsx'])).toEqual(
      only('code', 'js', 'fleet', 'desktop', 'synology'),
    );
    expect(matchLanes(['clients/tv-native/modules/launcher/android/Row.kt'])).toEqual(
      only('code', 'fleet', 'android'),
    );
  });

  it('compiles the native TV app when a native module it links changes', () => {
    expect(matchLanes(['packages/lan-reach/android/src/PinnedRequest.kt']).android).toBe(true);
    expect(matchLanes(['packages/lan-beacon/android/src/Beacon.kt']).android).toBe(true);
    expect(matchLanes(['packages/gl-film/common/Reel.cpp']).android).toBe(true);
    expect(matchLanes(['packages/gl-film/src/player.ts']).android).toBe(false);
    expect(matchLanes(['packages/room-call/android/build.gradle']).android).toBe(true);
    expect(matchLanes(['packages/room-call/android-linking.json']).android).toBe(true);
    expect(matchLanes(['packages/room-call/src/native/native-voice.ts']).android).toBe(false);
    expect(matchLanes(['packages/lan-reach/README.md']).android).toBe(false);
  });

  it('compiles the phone app for iOS when its native config or a module it links changes', () => {
    expect(matchLanes(['clients/mobile/app.json'])).toEqual(only('code', 'js', 'fleet', 'ios'));
    expect(matchLanes(['clients/mobile/app-intents/OpenTitleIntent.swift']).ios).toBe(true);
    expect(
      matchLanes(['clients/mobile/modules/app-language/ios/AppLanguageModule.swift']).ios,
    ).toBe(true);
    expect(matchLanes(['packages/lan-reach/ios/LanReach.swift']).ios).toBe(true);
    expect(matchLanes(['packages/room-call/ios/RoomCallModule.swift']).ios).toBe(true);
    expect(matchLanes(['packages/gl-film/ios/GlFilmView.swift']).ios).toBe(true);
  });

  it('leaves the iOS compile out of a change to the phone app the simulator build never bundles', () => {
    expect(matchLanes(['clients/mobile/src/app/index.tsx'])).toEqual(only('code', 'js', 'fleet'));
    expect(matchLanes(['clients/mobile/metro.config.ts'])).toEqual(only('code', 'js', 'fleet'));
    expect(matchLanes(['clients/mobile/README.md'])).toEqual(only());
  });

  it('compiles the Apple TV app when its native config or a module it links changes', () => {
    expect(matchLanes(['clients/tv-native/app.json'])).toEqual(
      only('code', 'js', 'fleet', 'android', 'tvos'),
    );
    expect(matchLanes(['clients/tv-native/modules/vlc-player/ios/VlcPlayerView.swift']).tvos).toBe(
      true,
    );
    expect(matchLanes(['packages/room-call/ios/RoomCallModule.swift']).tvos).toBe(true);
    expect(matchLanes(['packages/gl-film/GlFilm.podspec']).tvos).toBe(true);
  });

  it('leaves the Apple TV compile out of a change to its screens or to its Android side', () => {
    expect(matchLanes(['clients/tv-native/src/app.component.tsx']).tvos).toBe(false);
    expect(matchLanes(['clients/tv-native/modules/vlc-player/android/build.gradle']).tvos).toBe(
      false,
    );
  });

  it('opens every lane for a lockfile change', () => {
    expect(matchLanes(['bun.lock'])).toEqual(
      only('code', 'js', 'fleet', 'android', 'ios', 'tvos', 'desktop', 'synology', 'site', 'sdk'),
    );
  });

  it('puts the published SDK packages and the crates they vendor in the sdk lane', () => {
    expect(matchLanes(['packages/cli/src/cli.ts'])).toEqual(
      only('code', 'js', 'fleet', 'rust', 'synology', 'sdk'),
    );
    expect(matchLanes(['server/crates/kroma-module-host/src/lib.rs'])).toEqual(
      only('code', 'rust', 'synology', 'sdk'),
    );
    expect(matchLanes(['server/crates/kroma-engine/src/lib.rs'])).toEqual(
      only('code', 'rust', 'synology'),
    );
  });

  it('opens every lane when the pipeline itself changes or the files cannot be listed', () => {
    const all = only(...LANE_NAMES);

    expect(matchLanes(['.github/workflows/ci.yml'])).toEqual(all);
    expect(matchLanes('all')).toEqual(all);
  });

  it('leaves the app compiles, which call none of them, out of a change to a tool of the pipeline', () => {
    const lanes = matchLanes(['packages/ci-tools/src/lanes/lanes.ts']);

    expect(lanes).toEqual(
      only('code', 'js', 'fleet', 'desktop', 'rust', 'sdk', 'synology', 'site', 'spec'),
    );
  });

  it.each([
    ['a tool of the releases', 'packages/ci-tools/src/release/plan.ts', only('code', 'js')],
    ['a tool of the stores', 'packages/ci-tools/src/testflight/feed.ts', only('code', 'js')],
    ['the tools of the SDK', 'packages/ci-tools/src/sdk/stage.ts', only('code', 'js', 'sdk')],
  ])('leaves the builds alone for %s, which other workflows run', (_case, file, lanes) => {
    expect(matchLanes([file])).toEqual(lanes);
  });

  it('checks TypeScript for a source or its data, and for nothing else', () => {
    const js = ['a.tsx', 'a.mjs', 'a.json', 'a.css'].map((file) => matchLanes([file]).js);
    const others = ['server/a.rs', '.github/a.yml', 'a.sh', 'docs/a.json'].map(
      (file) => matchLanes([file]).js,
    );

    expect(js).toEqual([true, true, true, true]);
    expect(others).toEqual([false, false, false, false]);
  });

  it('checks a release workflow or its scripts as code, and builds nothing for it', () => {
    expect(
      matchLanes(['.github/workflows/release-notes.yml', '.github/scripts/draft-release-notes.sh']),
    ).toEqual(only('code'));
    expect(matchLanes(['.github/workflows/synology.yml'])).toEqual(only('code', 'synology'));
  });

  it('puts the site in its own lane', () => {
    expect(matchLanes(['apps/www/src/routes/download.tsx'])).toEqual(
      only('code', 'js', 'fleet', 'site'),
    );
  });

  it('builds the site for a setup guide, the one prose it renders', () => {
    expect(matchLanes(['docs/setup/docker.md'])).toEqual(only('site'));
    expect(matchLanes(['apps/www/content/docs/docker.fr.md'])).toEqual(only('site'));
    expect(matchLanes(['docs/writing-docs.md'])).toEqual(only());
  });

  it('puts a spec chapter in the spec lane, where no other prose goes', () => {
    expect(matchLanes(['docs/spec/accounts/notifications.md'])).toEqual(only('spec'));
    expect(matchLanes(['docs/spec/requirements.json'])).toEqual(only('spec'));
    expect(matchLanes(['docs/rfcs/441-notification-subjects.md'])).toEqual(only());
  });

  it('builds nothing for prose that lives inside a code tree', () => {
    expect(matchLanes(['modules/README.md'])).toEqual(only());
    expect(matchLanes(['server/README.md'])).toEqual(only());
    expect(matchLanes(['packages/ui/src/components/README.md'])).toEqual(only());
  });
});

describe('forPush', () => {
  it('leaves the client builds and the SDK package to Build & Release', () => {
    expect(forPush(['bun.lock'])).toEqual(
      only('code', 'js', 'android', 'ios', 'tvos', 'desktop', 'synology', 'site'),
    );
  });

  it('keeps every other lane a change opens', () => {
    expect(forPush(['server/src/main.rs'])).toEqual(only('code', 'rust', 'synology'));
  });

  it('leaves the Apple apps to their archives when the packages stay as they were', () => {
    expect(forPush(['clients/mobile/app.json', 'clients/tv-native/app.json'])).toEqual(
      only('code', 'js', 'android'),
    );
    expect(forPush(['.github/workflows/ci.yml'])).toMatchObject({ ios: false, tvos: false });
  });

  it.each([
    ['a patch', ['patches/expo-video@1.0.0.patch']],
    ['a change nobody can list', 'all'],
  ] as const)('compiles the Apple apps for %s, to save the compiler cache', (_case, files) => {
    expect(forPush(files)).toMatchObject({ ios: true, tvos: true });
  });
});
