import { describe, expect, it, vi } from 'vitest';
import type { KromaModule } from './module';
import { ModuleRegistry } from './registry';
import { settleModules } from './settle';

function mod(id: string, dependencies?: Record<string, string>): KromaModule {
  return { id, version: '1.0.0', dependencies };
}

describe('settleModules', () => {
  it('registers what loaded and returns its ids', () => {
    const registry = new ModuleRegistry();
    const dropped = vi.fn();

    const kept = settleModules(registry, [mod('a'), mod('b')], dropped);

    expect(kept).toEqual(['a', 'b']);
    expect(registry.ids()).toEqual(['a', 'b']);
    expect(dropped).not.toHaveBeenCalled();
  });

  it('keeps a module whose dependency arrives in the same batch, whatever the order', () => {
    const registry = new ModuleRegistry();

    const kept = settleModules(registry, [mod('child', { parent: '*' }), mod('parent')], vi.fn());

    expect(kept).toEqual(['child', 'parent']);
  });

  it('drops a module whose dependency is not installed, and whatever needed it', () => {
    const registry = new ModuleRegistry();
    const dropped = vi.fn();

    const kept = settleModules(
      registry,
      [mod('ok'), mod('orphan', { ghost: '*' }), mod('grandchild', { orphan: '*' })],
      dropped,
    );

    expect(kept).toEqual(['ok']);
    expect(registry.ids()).toEqual(['ok']);
    expect(dropped).toHaveBeenCalledWith('orphan', 'depends on "ghost", which is not installed');
    expect(dropped).toHaveBeenCalledWith(
      'grandchild',
      'depends on "orphan", which is not installed',
    );
  });

  it('drops the whole batch on a dependency cycle', () => {
    const registry = new ModuleRegistry();
    const dropped = vi.fn();

    const kept = settleModules(registry, [mod('a', { b: '*' }), mod('b', { a: '*' })], dropped);

    expect(kept).toEqual([]);
    expect(registry.ids()).toEqual([]);
    expect(dropped).toHaveBeenCalledWith('a', expect.stringMatching(/^dependency cycle/));
  });

  it('drops the batch when a module fails, in its own words, as its dependencies are read', () => {
    const registry = new ModuleRegistry();
    const dropped = vi.fn();
    const get = vi.fn().mockThrow('not today');
    const broken = Object.defineProperty(mod('broken'), 'optionalDependencies', { get });

    const kept = settleModules(registry, [mod('ok'), broken], dropped);

    expect(kept).toEqual([]);
    expect(dropped).toHaveBeenCalledWith('ok', 'dependency cycle (not today)');
  });

  it('leaves a module the registry already holds alone', () => {
    const registry = new ModuleRegistry().register(mod('a'));

    const kept = settleModules(registry, [mod('a')], vi.fn());

    expect(kept).toEqual([]);
    expect(registry.ids()).toEqual(['a']);
  });
});
