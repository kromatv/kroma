import { describe, expect, it } from 'vitest';
import { POSTERS_TARGET, withFilmPosters } from './with-film-posters';
import { withNotificationService } from './with-notification-service';
import { extensionSettings, prebuild, readIos, targetNames, xcodeApp } from './xcode-app.fixture';

const posters = (config: Parameters<typeof withFilmPosters>[0]) =>
  withFilmPosters(withNotificationService(config));

describe('the film posters Expo plugin', () => {
  it('adds its extension beside the others', async () => {
    const root = xcodeApp();

    const project = await prebuild(root, posters);

    expect(targetNames(project).sort()).toEqual([
      'KROMA',
      POSTERS_TARGET,
      'KromaNotificationService',
    ]);
  });

  it('signs the extension under the app bundle id, with no entitlement', async () => {
    const root = xcodeApp();

    const project = await prebuild(root, withFilmPosters);

    const settings = extensionSettings(project, POSTERS_TARGET);
    const id = '"tv.kroma.app.FilmPosters"';
    expect(settings.map((held) => held.PRODUCT_BUNDLE_IDENTIFIER)).toEqual([id, id]);
    expect(settings.map((held) => held.CODE_SIGN_ENTITLEMENTS)).toEqual([undefined, undefined]);
  });

  it('compiles what draws the poster and what reads it', async () => {
    const root = xcodeApp();

    const project = await prebuild(root, withFilmPosters);

    for (const name of ['FilmPosterProvider.swift', 'FilmFile.swift']) {
      expect(readIos(root, POSTERS_TARGET, name)).not.toBe('');
      expect(project.writeSync()).toContain(`${POSTERS_TARGET}/${name}`);
    }
  });

  it('draws the files of KROMA and no others', async () => {
    const root = xcodeApp();

    await prebuild(root, withFilmPosters);

    const plist = readIos(root, POSTERS_TARGET, `${POSTERS_TARGET}-Info.plist`);
    expect(plist).toContain('<string>com.apple.quicklook.thumbnail</string>');
    expect(plist).toContain('<string>$(PRODUCT_MODULE_NAME).FilmPosterProvider</string>');
    expect(plist).toContain(
      '<key>QLSupportedContentTypes</key><array><string>tv.kroma.kmov</string></array>',
    );
  });
});
