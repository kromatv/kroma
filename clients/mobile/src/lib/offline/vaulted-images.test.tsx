// @vitest-environment jsdom

import type { ImageBackend, ImageBackendProps } from '@kromatv/ui/kit';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArtVault } from './art-vault';
import { ART_FOLDER, fakeDisk } from './art-disk.fixture';

const phone = vi.hoisted(() => ({ reachable: true }));

vi.mock('./offline', () => ({ useServerReachable: () => phone.reachable }));

const { vaultedImages } = await import('./vaulted-images');

const POSTER = 'https://kroma.test/api/images/poster/dune?w=480';

function drawing() {
  const drawn: ImageBackendProps[] = [];
  const backend: ImageBackend = {
    fades: true,
    render: (props) => {
      drawn.push(props);
      return <span>{props.uri}</span>;
    },
  };
  return { backend, drawn };
}

async function opened(kept: string[] = []) {
  const vault = new ArtVault(
    fakeDisk({ entries: kept.map((url) => ({ url, file: 'dune', bytes: 1, at: 0 })) }).disk,
  );
  await vault.open();
  return vault;
}

const image: ImageBackendProps = { uri: POSTER, fit: 'cover', style: undefined, fadeMs: 0 };

beforeEach(() => {
  phone.reachable = true;
});

describe('vaultedImages', () => {
  it('draws the server address and keeps the picture once it loads', async () => {
    const vault = await opened();
    const keep = vi.spyOn(vault, 'keep').mockImplementation(() => undefined);
    const { backend, drawn } = drawing();

    render(vaultedImages(backend, vault).render(image));
    act(() => drawn.at(-1)?.onLoad?.({ width: 480, height: 720 }));

    expect(drawn.at(-1)?.uri).toBe(POSTER);
    expect(keep).toHaveBeenCalledWith(POSTER);
  });

  it('draws the kept copy while the server is out of reach', async () => {
    phone.reachable = false;
    const vault = await opened([POSTER]);
    const { backend, drawn } = drawing();

    render(vaultedImages(backend, vault).render(image));

    expect(drawn.at(-1)?.uri).toBe(`${ART_FOLDER}dune`);
  });

  it('draws the address it was given when nothing is kept, and keeps nothing offline', async () => {
    phone.reachable = false;
    const vault = await opened();
    const keep = vi.spyOn(vault, 'keep');
    const onLoad = vi.fn();
    const { backend, drawn } = drawing();

    render(vaultedImages(backend, vault).render({ ...image, onLoad }));
    act(() => drawn.at(-1)?.onLoad?.(null));

    expect(drawn.at(-1)?.uri).toBe(POSTER);
    expect(keep).not.toHaveBeenCalled();
    expect(onLoad).toHaveBeenCalledWith(null);
  });

  it('draws the kept copy once the vault reads its index, after a first draw without it', async () => {
    phone.reachable = false;
    const vault = new ArtVault(
      fakeDisk({ entries: [{ url: POSTER, file: 'dune', bytes: 1, at: 0 }] }).disk,
    );
    const { backend, drawn } = drawing();

    render(vaultedImages(backend, vault).render(image));
    const first = drawn.at(-1)?.uri;
    await act(() => vault.open());

    expect(first).toBe(POSTER);
    expect(drawn.at(-1)?.uri).toBe(`${ART_FOLDER}dune`);
  });
});
