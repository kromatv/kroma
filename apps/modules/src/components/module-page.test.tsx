import { KitProvider } from '@kromatv/ui/kit';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { listed } from '#site/lib/listed-module.fixture';
import { ModuleBanner } from './module-banner.component.tsx';
import { ModuleHeadlines } from './module-headlines.component.tsx';
import { ModuleInformation } from './module-information.component.tsx';
import { ModuleInstall } from './module-install.component.tsx';
import { ModulePage } from './module-page.component.tsx';
import { ModuleRelated } from './module-related.component.tsx';

const vpn = listed('tv.kroma.vpn', {
  name: 'VPN',
  tagline: 'Nothing leaks.',
  author: 'KROMA',
  category: 'network',
  license: 'AGPL-3.0-or-later',
  repository: 'https://github.com/kromatv/kroma',
  dependencies: { 'tv.kroma.torrents': '^0.7' },
  url: 'https://dl.test/vpn.kmod',
});

const STORE = { modules: [vpn], history: [], registry: 'https://modules.kroma.tv' };

const linkTo = (name: string) => screen.getByRole('link', { name }).getAttribute('href');

describe('the page of a module', () => {
  it('stands under a way back to the store', () => {
    render(<ModulePage module={vpn} {...STORE} />, { wrapper: KitProvider });

    expect(linkTo('All modules')).toBe('/');
    expect(screen.getByRole('heading', { name: 'VPN' })).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Information' })).toBeDefined();
  });

  it('says so when the store does not list the module', () => {
    render(<ModulePage module={null} {...STORE} />, { wrapper: KitProvider });

    expect(screen.getByText('No such module')).toBeDefined();
    expect(linkTo('All modules')).toBe('/');
  });

  it('opens on its name, what it is for and its file', () => {
    render(<ModuleBanner module={vpn} />);

    expect(screen.getByRole('heading', { name: 'VPN' })).toBeDefined();
    expect(screen.getByText('Nothing leaks.')).toBeDefined();
    expect(linkTo('Download .kmod')).toBe('https://dl.test/vpn.kmod');
  });

  it('offers no file for a module that has none', () => {
    render(<ModuleBanner module={listed('notes')} />);

    expect(screen.getByRole('heading', { name: 'notes' })).toBeDefined();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('gives its headlines on one line', () => {
    const { container } = render(<ModuleHeadlines module={vpn} />);

    expect(container.textContent).toBe('CategoryNetworkVersion1.0.0DeveloperKROMA');
  });

  it('says where to install it', () => {
    render(<ModuleInstall name="VPN" />);

    expect(screen.getByText(/^Open Admin, Modules, then VPN\./)).toBeDefined();
  });

  it('leads to its source and its licence', () => {
    render(<ModuleInformation module={vpn} released="2026-03-01T09:30:00Z" />);

    expect(screen.getByText('March 1, 2026')).toBeDefined();
    expect(linkTo('Source code')).toBe('https://github.com/kromatv/kroma');
    expect(linkTo('Read the license')).toBe('https://spdx.org/licenses/AGPL-3.0-or-later.html');
  });

  it('has no list of links for a module that gives none', () => {
    render(<ModuleInformation module={listed('notes')} released={undefined} />);

    expect(screen.queryByRole('heading', { name: 'Links' })).toBeNull();
  });

  it('leads to the modules it needs, and names no shelf that is empty', () => {
    const torrents = listed('tv.kroma.torrents', { name: 'Downloads' });
    render(<ModuleRelated module={vpn} modules={[vpn, torrents]} />);

    expect(linkTo('Downloads')).toBe('/module/tv.kroma.torrents');
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Needed with it']);
  });
});
