import { describe, expect, it } from 'vitest';
import { manifestFor, packageJsonFor, tsconfigFor } from './manifests';
import { answers, V } from './plan.fixture';

describe('manifestFor', () => {
  it('declares a remote entry for a module with a page and none for one without', () => {
    expect(manifestFor(answers(), V).feRemote).toEqual({ module: './remoteEntry.js' });
    expect(manifestFor(answers({ kind: 'ui' }), V).feRemote).toEqual({
      module: './remoteEntry.js',
    });
    expect(manifestFor(answers({ kind: 'server' }), V).feRemote).toBeUndefined();
  });

  it('declares storage only when the answers asked for it', () => {
    expect(manifestFor(answers({ storage: true }), V).storage).toEqual({});
    expect(manifestFor(answers(), V).storage).toBeUndefined();
  });

  it('floors the server range at the version it was written against', () => {
    expect(manifestFor(answers(), V).engines).toEqual({ server: '>=1.2.3' });
    expect(manifestFor(answers(), { ...V, server: '0.0.0' }).engines).toEqual({ server: '*' });
  });
});

describe('packageJsonFor', () => {
  it('is nothing for a component of the repository, whose crates are beside it', () => {
    expect(packageJsonFor(answers({ kind: 'server', home: 'kroma' }), V)).toBeNull();
  });

  it('is the SDK alone for a component of its own, which takes its crates and its CLI from it', () => {
    const pkg = packageJsonFor(answers({ kind: 'server' }), V);

    expect(pkg).toMatchObject({ dependencies: { '@kromatv/sdk': '^1.2.3' } });
    expect(pkg?.dependencies).not.toHaveProperty('zod');
    expect(pkg?.devDependencies).toBeUndefined();
    expect(pkg?.scripts).not.toHaveProperty('typecheck');
  });

  it('links the workspace and exports the page inside the repository', () => {
    const pkg = packageJsonFor(answers({ home: 'kroma' }), V);

    expect(pkg).toMatchObject({
      name: '@kromatv/module-notes',
      exports: { '.': './ui/src/module.tsx' },
      dependencies: { '@kromatv/module-sdk': 'workspace:*', '@kromatv/ui': 'workspace:*' },
    });
    expect(pkg?.overrides).toBeUndefined();
  });

  it('depends on the published SDK outside it, and installs no React Native', () => {
    const pkg = packageJsonFor(answers(), V);

    expect(pkg).toMatchObject({
      name: 'tv.acme.notes',
      dependencies: { '@kromatv/sdk': '^1.2.3' },
      devDependencies: {
        react: '^19.3.0',
        '@testing-library/react': '^16.3.3',
        jsdom: '^30.1.3',
        'react-dom': '^19.3.0',
        vitest: '^5.1.2',
        '@types/react': '^19.3.0',
        typescript: '^7.1.2',
      },
    });
    expect(pkg?.devDependencies).not.toHaveProperty('react-native');
    expect(pkg?.overrides).toBeUndefined();
    expect(pkg?.exports).toBeUndefined();
  });
});

describe('tsconfigFor', () => {
  it('is nothing for a module with no page', () => {
    expect(tsconfigFor(answers({ kind: 'server' }), 0)).toBeNull();
  });

  it('reaches the repository’s base config by how deep the module sits', () => {
    expect(tsconfigFor(answers({ home: 'kroma' }), 2)?.extends).toBe('../../tsconfig.base.json');
    expect(tsconfigFor(answers({ home: 'kroma' }), 3)?.extends).toBe('../../../tsconfig.base.json');
  });

  it('reads the domains of the client in the repository, where no import names them all', () => {
    const include = tsconfigFor(answers({ home: 'kroma' }), 2)?.include;

    expect(include).toContain('../../packages/client/src/api/*/client.ts');
  });

  it('extends the published SDK’s config outside it', () => {
    expect(tsconfigFor(answers(), 0)).toEqual({
      extends: '@kromatv/sdk/tsconfig',
      include: ['ui/src'],
    });
  });
});
