// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Text } from '#ui/components/atoms/text';
import { Drawer } from '#ui/components/organisms/drawer';
import { SafeInsetsProvider } from '#ui/lib/layout/safe-insets';
import { DIALOG_PAD, dialogPad, SURFACE_WIDTH } from '#ui/lib/surface/surface-shell';
import { windowWidth } from '#ui/testing';
import { Dialog } from './dialog.component';

afterEach(cleanup);

const width = (name: string) => getComputedStyle(screen.getByRole('dialog', { name })).width;

const height = (name: string) => getComputedStyle(screen.getByRole('dialog', { name })).height;

const pad = (name: string) => {
  const band = screen.getByRole('dialog', { name }).firstElementChild as HTMLElement;
  return getComputedStyle(band).paddingLeft;
};

describe("a panel's width", () => {
  it('is a step on the kit ladder rather than a number the call site invented', () => {
    render(
      <Dialog.Root open title="Modifier" width="lg">
        <Text>Corps</Text>
      </Dialog.Root>,
    );
    expect(width('Modifier')).toBe(`${SURFACE_WIDTH.lg}px`);
  });

  it('defaults to the step a form takes, which is what most panels hold', () => {
    render(
      <Dialog.Root open title="Modifier">
        <Text>Corps</Text>
      </Dialog.Root>,
    );
    expect(width('Modifier')).toBe(`${SURFACE_WIDTH.md}px`);
  });

  it('is the same ladder on a sheet anchored to an edge', () => {
    render(
      <Drawer.Root open title="Registres" width="xs">
        <Text>Corps</Text>
      </Drawer.Root>,
    );
    expect(width('Registres')).toBe(`${SURFACE_WIDTH.xs}px`);
  });
});

describe("a panel's height", () => {
  it('follows its content unless asked to take the window', () => {
    render(
      <>
        <Dialog.Root open title="Court">
          <Text>Corps</Text>
        </Dialog.Root>
        <Dialog.Root open title="Liste" fullHeight>
          <Text>Corps</Text>
        </Dialog.Root>
      </>,
    );

    expect([height('Court'), height('Liste')]).toEqual(['auto', '100%']);
  });
});

describe("a panel's gutter", () => {
  it('frames a panel on a desk with the step the kit draws it at', () => {
    windowWidth(1440);

    render(
      <Dialog.Root open title="Modifier">
        <Text>Corps</Text>
      </Dialog.Root>,
    );

    expect(pad('Modifier')).toBe(`${DIALOG_PAD}px`);
  });

  it('gives a phone the column back, since 40 of each edge is most of its width', () => {
    windowWidth(390);

    render(
      <Dialog.Root open title="Modifier">
        <Text>Corps</Text>
      </Dialog.Root>,
    );

    expect(pad('Modifier')).toBe(`${dialogPad(390)}px`);
    windowWidth(1024);
  });
});

const PHONE = { top: 54, right: 0, bottom: 34, left: 0 };

const frame = (name: string) => {
  const overlay = screen.getByRole('dialog', { name }).parentElement;
  return getComputedStyle(overlay ?? document.body);
};

describe("a panel on a phone's full screen", () => {
  it('stays clear of the status bar and the home indicator the shell reports', () => {
    windowWidth(390);

    render(
      <SafeInsetsProvider insets={PHONE}>
        <Dialog.Root open title="Pays">
          <Text>Corps</Text>
        </Dialog.Root>
      </SafeInsetsProvider>,
    );

    expect([frame('Pays').paddingTop, frame('Pays').paddingBottom]).toEqual(['70px', '50px']);
    windowWidth(1024);
  });

  it('keeps the plain gutter where no shell reports any inset', () => {
    windowWidth(390);

    render(
      <Dialog.Root open title="Pays">
        <Text>Corps</Text>
      </Dialog.Root>,
    );

    expect([frame('Pays').paddingTop, frame('Pays').paddingBottom]).toEqual(['16px', '16px']);
    windowWidth(1024);
  });

  it('lifts the bands of a sheet that runs the full height of the window', () => {
    render(
      <SafeInsetsProvider insets={PHONE}>
        <Drawer.Root open title="Registres" width="xs">
          <Text>Corps</Text>
        </Drawer.Root>
      </SafeInsetsProvider>,
    );

    const sheet = getComputedStyle(screen.getByRole('dialog', { name: 'Registres' }));
    expect([sheet.paddingTop, sheet.paddingBottom]).toEqual(['54px', '34px']);
  });

  it('lifts a bottom sheet over the home indicator and leaves its top alone', () => {
    render(
      <SafeInsetsProvider insets={PHONE}>
        <Drawer.Root open side="bottom" title="Filtres">
          <Text>Corps</Text>
        </Drawer.Root>
      </SafeInsetsProvider>,
    );

    const sheet = getComputedStyle(screen.getByRole('dialog', { name: 'Filtres' }));
    expect([sheet.paddingTop, sheet.paddingBottom]).toEqual(['0px', '34px']);
  });
});
