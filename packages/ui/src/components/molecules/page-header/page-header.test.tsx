import { cleanup, fireEvent, render as renderRaw, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from '#ui/components/atoms/button';
import { Text } from '#ui/components/atoms/text';
import { breakpoint } from '#ui/core/tokens';
import { declared, onScreen } from '#ui/testing';
import { createStyleTestHost } from '#ui/testing-style';
import { Anchor } from '#ui/anchor.fixture';
import { PageHeader } from './page-header.component';

const render = (ui: ReactElement) => renderRaw(onScreen(ui));

const markup = (ui: ReactElement): string => {
  const { container } = render(ui);
  const html = container.innerHTML;
  cleanup();
  return html;
};

const styleHost = createStyleTestHost();

afterEach(() => {
  styleHost.pinDesignWidth();
});

describe('a header written with nothing but a title', () => {
  it('draws the title column and no other band', () => {
    const bare = markup(
      <PageHeader.Root>
        <PageHeader.Title>Utilisateurs</PageHeader.Title>
      </PageHeader.Root>,
    );
    expect(bare).not.toContain('Comptes');
    expect(bare).toContain('Utilisateurs');
  });
});

describe('a header with children no part claims', () => {
  it('draws them around the title, in the order they were written', () => {
    const { container } = render(
      <PageHeader.Root>
        <Text>Comptes</Text>
        <PageHeader.Title>Utilisateurs</PageHeader.Title>
        <View testID="rule" />
        <Text>12 personnes</Text>
      </PageHeader.Root>,
    );

    expect(container.textContent).toBe('ComptesUtilisateurs12 personnes');
  });
});

describe('PageHeader.Title', () => {
  it('is the page heading', () => {
    render(
      <PageHeader.Root>
        <PageHeader.Title>Utilisateurs</PageHeader.Title>
      </PageHeader.Root>,
    );
    expect(screen.getByRole('heading', { name: 'Utilisateurs' })).toBeTruthy();
  });

  it('keeps the suffix inside the heading, so it is read as part of it', () => {
    render(
      <PageHeader.Root>
        <PageHeader.Title suffix="12">Utilisateurs</PageHeader.Title>
      </PageHeader.Root>,
    );
    expect(screen.getByRole('heading').textContent).toBe('Utilisateurs 12');
  });

  it('draws a glyph before the title without lending it the heading name', () => {
    const { container } = render(
      <PageHeader.Root>
        <PageHeader.Title icon="flame">Tendances</PageHeader.Title>
      </PageHeader.Root>,
    );
    expect(container.querySelector('svg')).toBeTruthy();
    expect(screen.getByRole('heading').textContent).toBe('Tendances');
  });
});

describe('PageHeader.Actions', () => {
  it('sits outside the title column wherever it is written', () => {
    render(
      <PageHeader.Root>
        <PageHeader.Actions>
          <Text>Inviter</Text>
        </PageHeader.Actions>
        <PageHeader.Title>Utilisateurs</PageHeader.Title>
      </PageHeader.Root>,
    );
    const column = screen.getByRole('heading').parentElement as HTMLElement;
    expect(column.contains(screen.getByText('Inviter'))).toBe(false);
  });

  it('keeps its controls pressable', () => {
    const invite = vi.fn();
    render(
      <PageHeader.Root>
        <PageHeader.Title>Utilisateurs</PageHeader.Title>
        <PageHeader.Actions>
          <Button label="Inviter" onPress={invite} />
        </PageHeader.Actions>
      </PageHeader.Root>,
    );
    fireEvent.click(screen.getByLabelText('Inviter'));
    expect(invite).toHaveBeenCalledTimes(1);
  });

  it('leaves its controls their own focus', () => {
    render(
      <PageHeader.Root>
        <PageHeader.Title>Utilisateurs</PageHeader.Title>
        <PageHeader.Actions>
          <Button label="Inviter" />
        </PageHeader.Actions>
      </PageHeader.Root>,
    );
    const invite = screen.getByLabelText('Inviter');
    fireEvent.focus(invite);
    invite.focus();
    expect(document.activeElement).toBe(invite);
  });

  it('puts the way back before the heading, not among the actions', () => {
    const back = vi.fn();
    render(
      <PageHeader.Root>
        <PageHeader.Back label="Modules" onPress={back} />
        <PageHeader.Title>Acquisition</PageHeader.Title>
        <PageHeader.Actions>
          <Button label="Desinstaller" />
        </PageHeader.Actions>
      </PageHeader.Root>,
    );
    const rendered = screen.getByLabelText('Modules');
    const heading = screen.getByRole('heading');
    expect(rendered.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    fireEvent.click(rendered);
    expect(back).toHaveBeenCalledTimes(1);
  });
});

describe('PageHeader.Actions where they wrap', () => {
  it.each([
    [breakpoint.md, 'auto'],
    [390, '0px'],
  ])('at %s px wide, keeps a start margin of %s', (width, margin) => {
    styleHost.pinDesignWidth(width);

    styleHost.render(
      <PageHeader.Root>
        <PageHeader.Title>Mises a jour du serveur</PageHeader.Title>
        <PageHeader.Actions>
          <Text>Rechercher</Text>
        </PageHeader.Actions>
      </PageHeader.Root>,
    );

    const actions = screen.getByText('Rechercher').parentElement ?? document.body;
    expect(declared(actions, 'margin-left')).toBe(margin);
  });
});

describe('a PageHeader.Back that delegates its host to a link', () => {
  it('is the anchor itself, still sorted before the heading', () => {
    renderRaw(
      <PageHeader.Root>
        <PageHeader.Back label="Modules" asChild>
          <Anchor to="/admin/modules" />
        </PageHeader.Back>
        <PageHeader.Title>Acquisition</PageHeader.Title>
      </PageHeader.Root>,
    );
    const back = screen.getByLabelText('Modules');

    expect(back.tagName).toBe('A');
    expect(back.getAttribute('href')).toBe('/admin/modules');
    expect(back.compareDocumentPosition(screen.getByRole('heading'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it('keeps drawing the chevron inside the element it delegates to', () => {
    renderRaw(
      <PageHeader.Root>
        <PageHeader.Back label="Modules" asChild>
          <Anchor to="/admin/modules" />
        </PageHeader.Back>
        <PageHeader.Title>Acquisition</PageHeader.Title>
      </PageHeader.Root>,
    );

    expect(
      screen.getByLabelText('Modules').querySelector('.tabler-icon-chevron-left'),
    ).toBeTruthy();
  });
});
