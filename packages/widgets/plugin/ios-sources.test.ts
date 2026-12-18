import { describe, expect, it } from 'vitest';
import { kromaTokens } from '../src/compile/tokens.ts';
import type { TemplateBundle, WidgetNode, WidgetTemplate } from '../src/template/schema.ts';
import {
  extensionEntitlements,
  imageSetJson,
  extensionInfoPlist,
  localizableStrings,
  widgetBundleSwift,
  widgetTypeName,
} from './ios-sources.ts';

const content: WidgetNode = { type: 'mark', size: 20 };

function widget(kind: string, gallery: WidgetTemplate['gallery']): WidgetTemplate {
  return {
    kind,
    gallery,
    families: { inline: { content }, small: { content }, medium: { content } },
  };
}

function bundleOf(...widgets: WidgetTemplate[]): TemplateBundle {
  return { version: 1, tokens: kromaTokens(), widgets };
}

const continueWidget = widget('continue', {
  name: { en: 'Continue', fr: 'Reprendre' },
  description: { en: 'Pick up "where" you left off', fr: 'Reprenez' },
});

describe('widgetTypeName', () => {
  it('turns a dashed kind into a Swift type name', () => {
    expect(widgetTypeName('up-next')).toBe('UpNextWidget');
  });

  it('keeps the digits of a kind', () => {
    expect(widgetTypeName('top10')).toBe('Top10Widget');
  });
});

describe('widgetBundleSwift', () => {
  it('declares one widget per kind with its families in schema order', () => {
    const swift = widgetBundleSwift(
      bundleOf(continueWidget, widget('up-next', continueWidget.gallery)),
    );

    expect(swift).toContain('struct ContinueWidget: Widget {');
    expect(swift).toContain('families: [.small, .medium, .inline],');
    expect(swift).toContain('name: "widget.up-next.name",');
    expect(swift).toMatch(
      /@main\nstruct KromaWidgetsBundle: WidgetBundle \{\n {2}var body: some Widget \{\n {4}ContinueWidget\(\)\n {4}UpNextWidget\(\)\n/,
    );
  });

  it('refuses a bundle with no widget, which WidgetKit cannot load', () => {
    expect(() => widgetBundleSwift(bundleOf())).toThrow('no widget');
  });
});

describe('localizableStrings', () => {
  it('writes one strings file per gallery locale, escaping quotes', () => {
    const strings = localizableStrings(bundleOf(continueWidget));

    expect(Object.keys(strings)).toEqual(['en', 'fr']);
    expect(strings.en).toContain(
      '"widget.continue.description" = "Pick up \\"where\\" you left off";',
    );
    expect(strings.fr).toContain('"widget.continue.name" = "Reprendre";');
  });

  it('gives a locale missing a text the English one', () => {
    const late = widget('late', { name: { en: 'Late' }, description: { en: 'Only English' } });

    const strings = localizableStrings(bundleOf(continueWidget, late));

    expect(strings.fr).toContain('"widget.late.name" = "Late";');
  });

  it('refuses a locale that is not a language tag', () => {
    const odd = widget('odd', { name: { '../x': 'x' }, description: { en: 'x' } });

    expect(() => localizableStrings(bundleOf(odd))).toThrow('../x');
  });
});

describe('extensionInfoPlist', () => {
  it('declares the WidgetKit extension point with the app version pair', () => {
    const plist = extensionInfoPlist({ version: '0.1.3', build: '42', displayName: 'KROMA' });

    expect(plist).toContain(
      '<key>NSExtensionPointIdentifier</key><string>com.apple.widgetkit-extension</string>',
    );
    expect(plist).toContain('<key>CFBundleShortVersionString</key><string>0.1.3</string>');
    expect(plist).toContain('<key>CFBundleVersion</key><string>42</string>');
  });

  it('lets the extension load images from a plain-http server', () => {
    const plist = extensionInfoPlist({ version: '1', build: '1', displayName: 'KROMA' });

    expect(plist).toContain('<key>NSAllowsArbitraryLoads</key><true/>');
  });

  it('escapes a display name for XML', () => {
    const plist = extensionInfoPlist({ version: '1', build: '1', displayName: 'A & <B>' });

    expect(plist).toContain('<string>A &amp; &lt;B&gt;</string>');
  });
});

describe('extensionEntitlements', () => {
  it('entitles the extension to the app group the app writes to', () => {
    expect(extensionEntitlements()).toContain('<array><string>group.tv.kroma</string></array>');
  });
});

describe('imageSetJson', () => {
  it('names one universal picture, which Xcode scales for every screen', () => {
    expect(JSON.parse(imageSetJson('mark.png'))).toEqual({
      images: [{ filename: 'mark.png', idiom: 'universal' }],
      info: { author: 'xcode', version: 1 },
    });
  });
});
