// @vitest-environment jsdom
import { HOT_EVENT, ModuleRegistry } from '@kromatv/module-sdk';
import { afterEach, expect, it, vi } from 'vitest';
import { watchHotModules } from './hot-swap';

const OLD = { id: 'tv.kroma.notes', version: '1.0.0', navItems: [{ label: 'Old', to: '/notes' }] };
const NEW = { id: 'tv.kroma.notes', version: '1.0.0', navItems: [{ label: 'New', to: '/notes' }] };

function announce(detail: unknown): void {
  globalThis.dispatchEvent(new CustomEvent(HOT_EVENT, { detail }));
}

const stops: (() => void)[] = [];

afterEach(() => {
  for (const stop of stops.splice(0)) {
    stop();
  }
});

function watching(isDev: (id: string) => boolean) {
  const registry = new ModuleRegistry().register(OLD);
  const onSwap = vi.fn();
  stops.push(watchHotModules(registry, isDev, onSwap));
  return { registry, onSwap };
}

it('swaps a module kroma dev serves for the copy its entry announces', () => {
  const { registry, onSwap } = watching(() => true);

  announce(NEW);

  expect(registry.navItems().map((n) => n.label)).toEqual(['New']);
  expect(onSwap).toHaveBeenCalledOnce();
});

it('leaves a module from an installed bundle alone', () => {
  const { registry, onSwap } = watching(() => false);

  announce(NEW);

  expect(registry.navItems().map((n) => n.label)).toEqual(['Old']);
  expect(onSwap).not.toHaveBeenCalled();
});

it('ignores an announcement that carries no module', () => {
  const { onSwap } = watching(() => true);

  announce({ id: 'tv.kroma.notes' });
  globalThis.dispatchEvent(new Event(HOT_EVENT));

  expect(onSwap).not.toHaveBeenCalled();
});

it('stops listening once unsubscribed', () => {
  const registry = new ModuleRegistry().register(OLD);
  const onSwap = vi.fn();
  const stop = watchHotModules(registry, () => true, onSwap);

  stop();
  announce(NEW);

  expect(onSwap).not.toHaveBeenCalled();
});
