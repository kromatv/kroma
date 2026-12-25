import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compileModsAsync } from 'expo/config-plugins';
import { describe, expect, it } from 'vitest';
import withKeptGlView, { keptGlView } from './with-kept-gl-view';

const RULES = '-keep class com.facebook.react.turbomodule.** { *; }\n\n# Add any options here:\n';

describe('keptGlView', () => {
  it('keeps the constructor Expo makes the view with, after the rules of the template', () => {
    const rules = keptGlView(RULES);

    expect(rules.startsWith(RULES.trimEnd())).toBe(true);
    expect(rules).toContain(`-keepclassmembers class expo.modules.gl.GLView {
  public <init>(android.content.Context, expo.modules.kotlin.AppContext);
}
`);
  });

  it('changes nothing when the rule is there already', () => {
    const once = keptGlView(RULES);

    expect(keptGlView(once)).toBe(once);
  });
});

describe('withKeptGlView', () => {
  it('adds the rule when Expo generates the Android project', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'kept-gl-view-'));
    const rules = path.join(root, 'android', 'app', 'proguard-rules.pro');
    mkdirSync(path.dirname(rules), { recursive: true });
    writeFileSync(rules, RULES);

    await compileModsAsync(withKeptGlView({ name: 'KROMA', slug: 'kroma' }), {
      projectRoot: root,
      platforms: ['android'],
    });

    expect(readFileSync(rules, 'utf8')).toBe(keptGlView(RULES));
  });
});
