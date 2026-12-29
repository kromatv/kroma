import { act, render } from '@testing-library/react';
import { Activity } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KitProvider } from '#ui/configure';
import type { ImageBackend, ImageBackendProps } from '#ui/lib/image/image-backend.hook';
import { markImageReady, resetImageReady } from '#ui/lib/image/image-ready';
import { layout } from '#ui/testing';
import { Img, type ImgProps } from './img.component';

beforeEach(() => {
  vi.useFakeTimers();
  resetImageReady();
});

function mount(props: ImgProps, own: Partial<ImageBackend> = {}) {
  const leaves: ImageBackendProps[] = [];
  const backend: ImageBackend = {
    fades: true,
    render: (at) => {
      leaves.push(at);
      return <View />;
    },
    ...own,
  };
  const view = render(
    <KitProvider config={{ image: backend, ground: 'dark' }}>
      <Img {...props} />
    </KitProvider>,
  );
  return {
    fadeMs: () => leaves.at(-1)?.fadeMs,
    draws: () => leaves.length,
    fit: () => leaves.at(-1)?.fit,
    focal: () => leaves.at(-1)?.focal,
    placed: () => StyleSheet.flatten(leaves.at(-1)?.style),
    measure: (width: number, height: number) =>
      act(() => {
        for (const box of view.container.children) {
          layout(box, { width, height });
        }
      }),
    classes: () => (view.container.firstElementChild as HTMLElement).className,
    load: () => act(() => leaves.at(-1)?.onLoad?.({ width: 600, height: 900 })),
    settle: () => {
      act(() => {
        vi.advanceTimersByTime(400);
      });
    },
    rerender: (next: ImgProps) =>
      view.rerender(
        <KitProvider config={{ image: backend, ground: 'dark' }}>
          <Img {...next} />
        </KitProvider>,
      ),
  };
}

function mountKept(props: ImgProps) {
  const leaves: ImageBackendProps[] = [];
  const backend: ImageBackend = {
    fades: false,
    render: (at) => {
      leaves.push(at);
      return <Animated.View testID="art" style={at.style} />;
    },
  };
  const screen = (mode: 'visible' | 'hidden', at = props) => (
    <KitProvider config={{ image: backend, ground: 'dark' }}>
      <Activity mode={mode}>
        <Img {...at} />
      </Activity>
    </KitProvider>
  );
  const view = render(screen('visible'));
  return {
    load: () => {
      act(() => leaves.at(-1)?.onLoad?.({ width: 600, height: 900 }));
      act(() => {
        vi.advanceTimersByTime(1000);
      });
    },
    hide: () => view.rerender(screen('hidden')),
    show: () => view.rerender(screen('visible')),
    change: (next: ImgProps) => view.rerender(screen('visible', next)),
    opacity: () => view.getByTestId('art').style.opacity,
  };
}

const bare = () => mount({ src: null }).classes();

describe('Img on React Native', () => {
  it('fades in art that is not ready yet', () => {
    expect(mount({ src: 'a.jpg', duration: 400 }).fadeMs()).toBe(400);
  });

  it('draws art that is already ready at once', () => {
    markImageReady('a.jpg');

    expect(mount({ src: 'a.jpg', duration: 400 }).fadeMs()).toBe(0);
  });

  it('draws art at once the next time after it has loaded', () => {
    mount({ src: 'a.jpg', duration: 400 }).load();

    expect(mount({ src: 'a.jpg', duration: 400 }).fadeMs()).toBe(0);
  });

  it('stops drawing the background under opaque art once it has faded in', () => {
    const img = mount({ src: 'a.jpg', background: '#123456', opaque: true, duration: 400 });
    const filled = img.classes();
    expect(filled).not.toBe(bare());

    img.load();
    expect(img.classes()).toBe(filled);

    img.settle();
    expect(img.classes()).toBe(bare());
  });

  it('keeps it off while a cross-fade holds the faded art under the next', () => {
    const img = mount({ src: 'a.jpg', background: '#123456', opaque: true, duration: 400 });
    img.load();
    img.settle();

    img.rerender({ src: 'b.jpg', background: '#123456', opaque: true, duration: 400 });

    expect(img.classes()).toBe(bare());
  });

  it('draws it again while the next source loads with nothing under it', () => {
    const at = { background: '#123456', opaque: true, noCrossFade: true, duration: 400 };
    const img = mount({ src: 'a.jpg', ...at });
    const filled = img.classes();
    img.load();
    img.settle();

    img.rerender({ src: 'b.jpg', ...at });

    expect(img.classes()).toBe(filled);
  });

  it('draws a centred cover once, with nothing to measure when it loads', () => {
    const img = mount({ src: 'a.jpg', noCrossFade: true });
    const drawn = img.draws();

    img.load();

    expect(img.draws()).toBe(drawn);
  });

  it('draws contained art once in the middle of its box, with nothing to measure', () => {
    const img = mount({ src: 'a.jpg', fit: 'contain', noCrossFade: true });
    const drawn = img.draws();

    img.load();

    expect(img.draws()).toBe(drawn);
  });

  it('learns the size of art placed off-centre, to put its focal point there', () => {
    const img = mount({ src: 'a.jpg', position: '50% 28%', noCrossFade: true });
    const drawn = img.draws();

    img.load();

    expect(img.draws()).toBeGreaterThan(drawn);
  });

  it('puts the focal point of a cover where it was asked, once both sizes are known', () => {
    const img = mount({ src: 'a.jpg', position: '50% 25%', noCrossFade: true });
    expect(img.fit()).toBe('cover');

    img.measure(100, 100);
    img.load();

    expect(img.fit()).toBe('stretch');
    expect(img.placed()).toMatchObject({ left: 0, top: -12.5, width: 100, height: 150 });
  });

  it('stands a logo on the side of its box it was given, whole', () => {
    const img = mount({ src: 'a.png', fit: 'contain', position: 'left bottom' });

    img.measure(300, 90);
    img.load();

    expect(img.fit()).toBe('stretch');
    expect(img.placed()).toMatchObject({ left: 0, top: 0, width: 60, height: 90 });
  });

  it('tells a decoder that places the art on which side a logo stands', () => {
    const props: ImgProps = { src: 'a.png', fit: 'contain', position: 'left bottom' };

    const img = mount(props, { places: true });

    expect(img.fit()).toBe('contain');
    expect(img.focal()).toEqual({ x: 0, y: 1 });
  });

  it('leaves the focal point to a decoder that places the art, and draws once', () => {
    const img = mount({ src: 'a.jpg', position: '50% 28%', noCrossFade: true }, { places: true });
    const drawn = img.draws();

    img.load();

    expect(img.draws()).toBe(drawn);
    expect(img.fit()).toBe('cover');
    expect(img.focal()).toEqual({ x: 0.5, y: 0.28 });
    expect(img.placed()).toMatchObject({ top: 0, bottom: 0 });
  });

  it('follows its box to a new size', () => {
    const img = mount({ src: 'a.jpg', position: '50% 25%', noCrossFade: true });
    img.measure(100, 100);
    img.load();

    img.measure(100, 50);
    expect(img.placed()).toMatchObject({ top: -25, width: 100, height: 150 });
    img.measure(200, 50);

    expect(img.placed()).toMatchObject({ top: -62.5, width: 200, height: 300 });
  });

  it('settles on a box measured again at the same size', () => {
    const img = mount({ src: 'a.jpg', position: '50% 25%', noCrossFade: true });
    img.measure(100, 100);
    img.measure(100, 100);
    const drawn = img.draws();

    img.measure(100, 100);

    expect(img.draws()).toBe(drawn);
  });

  it('keeps the background under art that may be transparent', () => {
    const img = mount({ src: 'a.jpg', background: '#123456', duration: 400 });
    const filled = img.classes();

    img.load();
    img.settle();

    expect(img.classes()).toBe(filled);
  });

  it('keeps art that has faded in when its screen is shown again', () => {
    const img = mountKept({ src: 'a.jpg', duration: 400 });
    const before = img.opacity();
    img.load();

    img.hide();
    img.show();

    expect(before).toBe('0');
    expect(img.opacity()).toBe('1');
  });

  it('fades the next art in from nothing', () => {
    const img = mountKept({ src: 'a.jpg', duration: 400, noCrossFade: true });
    img.load();

    img.change({ src: 'b.jpg', duration: 400, noCrossFade: true });

    expect(img.opacity()).toBe('0');
  });
});
