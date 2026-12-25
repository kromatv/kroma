import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compileModsAsync } from 'expo/config-plugins';
import { describe, expect, it } from 'vitest';
import withKeptGl, { keptGl } from './with-kept-gl';

const RULES = '-keep class com.facebook.react.turbomodule.** { *; }\n\n# Add any options here:\n';

describe('keptGl', () => {
  it('keeps the constructor Expo makes the view with, after the rules of the template', () => {
    const rules = keptGl(RULES);

    expect(rules.startsWith(RULES.trimEnd())).toBe(true);
    expect(rules).toContain(`-keepclassmembers class expo.modules.gl.GLView {
  public <init>(android.content.Context, expo.modules.kotlin.AppContext);
}
`);
  });

  it('keeps the method the native half of expo-gl calls', () => {
    expect(keptGl(RULES)).toContain(`-keepclassmembers class expo.modules.gl.GLContext {
  public void flush();
}
`);
  });

  it('changes nothing when the rules are there already', () => {
    const once = keptGl(RULES);

    expect(keptGl(once)).toBe(once);
  });
});

describe('withKeptGl', () => {
  it('adds the rules when Expo generates the Android project', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'kept-gl-'));
    const rules = path.join(root, 'android', 'app', 'proguard-rules.pro');
    mkdirSync(path.dirname(rules), { recursive: true });
    writeFileSync(rules, RULES);

    await compileModsAsync(withKeptGl({ name: 'KROMA', slug: 'kroma' }), {
      projectRoot: root,
      platforms: ['android'],
    });

    expect(readFileSync(rules, 'utf8')).toBe(keptGl(RULES));
  });
});
