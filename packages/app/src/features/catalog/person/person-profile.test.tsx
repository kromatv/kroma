// @vitest-environment jsdom

import { PersonDetail } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { rowHolding, windowWidth } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';
import { PersonProfile, type PersonProfileProps } from './person-profile.component';

const nolan = PersonDetail.parse({
  tmdbId: 525,
  name: 'Christopher Nolan',
  biography: '  A British and American filmmaker.  ',
  birthday: '1970-07-30',
  placeOfBirth: 'London, England, UK',
  tmdbUrl: 'https://tmdb.test/person/525',
});

const unknown = PersonDetail.parse({ tmdbId: 1, name: 'Nobody', tmdbUrl: 'https://tmdb.test/1' });

const SHELL = testPlatform({ imageUrl: (path) => `https://nas.test${path}` });

const PHONE = testPlatform({
  imageUrl: SHELL.imageUrl,
  PageGutters: ({ children }) => children({ paddingLeft: 16, paddingRight: 16 }),
});

function draw(props: Partial<PersonProfileProps> = {}, shell = SHELL) {
  return render(
    <I18nProvider locale="en">
      <AppPlatformContext value={shell}>
        <PersonProfile
          name="Christopher Nolan"
          detail={nolan}
          portrait="/api/images/nolan.webp"
          roles={['Director', 'Writer']}
          titleCount={12}
          {...props}
        />
      </AppPlatformContext>
    </I18nProvider>,
  );
}

const portrait = () => screen.getByRole('img', { name: 'Christopher Nolan' });

afterEach(() => {
  cleanup();
  windowWidth(0);
});

describe("a person's profile", () => {
  it('writes their roles beside how many of their titles the library holds', () => {
    windowWidth(1440);

    draw();

    expect(screen.getByText('Director · Writer')).toBeTruthy();
    expect(screen.getByText('12 titles')).toBeTruthy();
  });

  it('loads the portrait from the shell at the size it is drawn', () => {
    windowWidth(1440);

    draw();

    expect(portrait().getAttribute('src')).toMatch(
      /^https:\/\/nas\.test\/api\/images\/nolan\.webp\?w=\d+$/,
    );
  });

  it('draws the heading the shell hands it', () => {
    windowWidth(390);

    draw({ heading: <h1>Christopher Nolan</h1> });

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Christopher Nolan');
  });

  it('writes the biography under its heading', () => {
    windowWidth(1440);

    draw();

    expect(screen.getByRole('heading', { name: 'Biography' })).toBeTruthy();
    expect(screen.getAllByText('A British and American filmmaker.')).not.toHaveLength(0);
  });

  it('stacks the facts beside the portrait on a compact page', () => {
    windowWidth(390);

    draw();

    expect(rowHolding(screen.getByText('Born'), 'Director · Writer')?.contains(portrait())).toBe(
      true,
    );
  });

  it('lays the facts out in a line under the portrait on a wide page', () => {
    windowWidth(1440);

    draw();

    expect(rowHolding(screen.getByText('Born'), 'Birthplace')?.contains(portrait())).toBe(false);
  });

  it('draws only who they are when the provider knows nothing more', () => {
    windowWidth(1440);

    draw({ detail: unknown, portrait: null });

    expect(screen.queryByText('Biography')).toBeNull();
    expect(screen.queryByText('Born')).toBeNull();
    expect(screen.getByText('12 titles')).toBeTruthy();
  });

  it('sits inside the margins the shell gives a page that runs to its edges', () => {
    windowWidth(390);

    draw({}, PHONE);

    expect(portrait().closest('[style*="padding-left: 16px"]')).not.toBeNull();
  });

  it('adds no margin where the page pads itself', () => {
    windowWidth(1440);

    draw();

    expect(portrait().closest('[style*="padding-left"]')).toBeNull();
  });

  it('writes only the count when no role is credited', () => {
    windowWidth(390);

    draw({ roles: [], titleCount: 1 });

    expect(screen.getByText('1 title')).toBeTruthy();
    expect(screen.queryByText('·')).toBeNull();
  });

  it('leaves the count out when the library holds none of their titles', () => {
    windowWidth(1440);

    draw({ titleCount: 0 });

    expect(screen.getByText('Director · Writer')).toBeTruthy();
    expect(screen.queryByText(/titles?$/)).toBeNull();
    expect(screen.queryByText('·')).toBeNull();
  });

  it('writes nothing under the name with no role and none of their titles', () => {
    windowWidth(390);

    draw({ roles: [], titleCount: 0 });

    expect(screen.queryByText(/\btitles?$/)).toBeNull();
    expect(screen.getByText('Born')).toBeTruthy();
  });
});
