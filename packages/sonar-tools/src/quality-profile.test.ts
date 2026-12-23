import { afterEach, describe, expect, it, vi } from 'vitest';
import { activeRules } from './quality-profile';

const rule = (repository: string, key: string, params: Record<string, string> = {}) => {
  const written = Object.entries(params).map(
    ([name, value]) => `<parameter><key>${name}</key><value>${value}</value></parameter>`,
  );
  return `<rule><repositoryKey>${repository}</repositoryKey><key>${key}</key><parameters>${written.join('')}</parameters></rule>`;
};

const PROFILES = JSON.stringify({
  profiles: [
    { name: 'Python', language: 'py' },
    { name: 'Way & on', language: 'ts' },
  ],
});

function sonar(profiles: string, xml = ''): string[] {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    return new Response(url.includes('/search?') ? profiles : xml);
  });
  return asked;
}

afterEach(() => vi.unstubAllGlobals());

describe('activeRules', () => {
  it('reads the rules of the TypeScript profile, with what each is set to', async () => {
    const xml = [
      rule('typescript', 'S3776', { threshold: '15', other: '' }),
      rule('typescript', 'S100'),
      rule('javascript', 'S200'),
    ].join('\n');
    const asked = sonar(PROFILES, `<profile><rules>${xml}</rules></profile>`);

    const active = await activeRules();

    expect([...active]).toEqual([
      ['S3776', { threshold: '15', other: '' }],
      ['S100', {}],
    ]);
    expect(asked[1]).toContain('language=ts&qualityProfile=Way%20%26%20on');
  });

  it('reads a parameter the profile left empty', async () => {
    const parameter = '<parameter><key>format</key><value/></parameter>';
    sonar(PROFILES, rule('typescript', 'S101').replace('<parameters>', `<parameters>${parameter}`));

    expect([...(await activeRules())]).toEqual([['S101', { format: '' }]]);
  });

  it('fails when the project has no TypeScript profile', async () => {
    sonar('{"profiles":[{"name":"Python","language":"py"}]}');

    await expect(activeRules()).rejects.toThrow('no TypeScript quality profile');
  });

  it('refuses a rule key that is not one of Sonar', async () => {
    sonar(PROFILES, rule('typescript', 'CommentedCode'));

    await expect(activeRules()).rejects.toThrow();
  });

  it('names the page that did not answer', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));

    await expect(activeRules()).rejects.toThrow(/^\/qualityprofiles\/search\S+: HTTP 503$/);
  });

  it('refuses an answer too large to be a profile', async () => {
    sonar('x'.repeat(5_000_001));

    await expect(activeRules()).rejects.toThrow('response over 5000000 bytes');
  });
});
