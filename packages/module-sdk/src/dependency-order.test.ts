import { describe, expect, it } from 'vitest';
import { depEntries, dependencyOrder } from './dependency-order';
import type { KromaModule } from './module';

describe('depEntries', () => {
  it('returns [] for undefined', () => {
    expect(depEntries(undefined)).toEqual([]);
  });

  it('normalizes a package.json-style map, dropping "*" ranges', () => {
    expect(depEntries({ a: '^1.0.0', b: '*' })).toEqual([
      { id: 'a', version: '^1.0.0' },
      { id: 'b', version: undefined },
    ]);
  });

  it('treats an empty-string range as no constraint', () => {
    expect(depEntries({ a: '' })).toEqual([{ id: 'a', version: undefined }]);
  });

  it('is empty for a manifest that declares none', () => {
    expect(depEntries()).toEqual([]);
    expect(depEntries({})).toEqual([]);
  });
});

type Declared = Omit<KromaModule, 'version'>;

const registered = (modules: Declared[]) =>
  new Map(modules.map((module) => [module.id, { version: '1.0.0', ...module }]));

const orderOf = (...modules: Declared[]) =>
  dependencyOrder(registered(modules)).map(({ id }) => id);

describe('dependencyOrder', () => {
  it('keeps the order of registration where nothing depends on anything', () => {
    expect(orderOf({ id: 'b' }, { id: 'a' }, { id: 'c' })).toEqual(['b', 'a', 'c']);
  });

  it('holds a module back until every dependency it names is up', () => {
    const order = orderOf(
      { id: 'page', dependencies: { api: '*', store: '*' } },
      { id: 'store', dependencies: { disk: '*' } },
      { id: 'api' },
      { id: 'disk' },
    );

    expect(order).toEqual(['api', 'disk', 'store', 'page']);
  });

  it('waits for an optional dependency only when it is registered', () => {
    const page = { id: 'page', optionalDependencies: { api: '*', gone: '*' } };

    expect(orderOf(page, { id: 'api' })).toEqual(['api', 'page']);
    expect(orderOf(page)).toEqual(['page']);
  });

  it('takes a dependency named as both hard and optional once', () => {
    const page = { id: 'page', dependencies: { api: '*' }, optionalDependencies: { api: '*' } };

    expect(orderOf(page, { id: 'api' })).toEqual(['api', 'page']);
  });

  it('names the first dependency that is not registered', () => {
    const page = { id: 'page', dependencies: { api: '*', gone: '*', lost: '*' } };

    expect(() => orderOf(page, { id: 'api' })).toThrow(
      'module "page" depends on "gone", which is not registered',
    );
  });

  it('names every module a cycle holds, and none outside it', () => {
    const modules: Declared[] = [
      { id: 'free' },
      { id: 'a', dependencies: { b: '*' } },
      { id: 'b', dependencies: { a: '*' } },
      { id: 'after', dependencies: { b: '*' } },
      { id: 'self', dependencies: { self: '*' } },
    ];

    expect(() => orderOf(...modules)).toThrow('module dependency cycle among [a, b, after, self]');
  });

  it('refuses a module that waits for itself alone', () => {
    expect(() => orderOf({ id: 'self', dependencies: { self: '*' } })).toThrow(
      'module dependency cycle among [self]',
    );
  });
});
