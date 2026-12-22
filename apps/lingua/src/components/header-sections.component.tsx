import { Row } from '@kromatv/ui/kit/atoms/box';
import type { IconName } from '@kromatv/ui/kit/atoms/icon';
import { useLocation } from '@tanstack/react-router';
import { NavItem, type NavTarget } from '#site/components/nav-item.component';
import { type Section, sectionOf } from '#site/lib/sections';
import type { Viewer } from '#site/lib/views';

interface Entry {
  section: Section;
  to: NavTarget;
  icon: IconName;
  label: string;
  short: string;
}

const PROJECTS: Entry = {
  section: 'projects',
  to: '/',
  icon: 'folders',
  label: 'Projects',
  short: 'Projects',
};

const CONTRIBUTIONS: Entry = {
  section: 'contributions',
  to: '/contributions',
  icon: 'git-pull-request',
  label: 'My contributions',
  short: 'Contributions',
};

const STATUS: Entry = {
  section: 'status',
  to: '/setup',
  icon: 'activity',
  label: 'Status',
  short: 'Status',
};

/** Lingua's sections, the current one marked, the viewer's own only once they signed in; without icons and in fewer words unless `wide`. */
export function HeaderSections({
  viewer,
  wide,
}: Readonly<{ viewer: Viewer | null; wide: boolean }>) {
  const here = sectionOf(useLocation({ select: (location) => location.pathname }));
  const entries = viewer ? [PROJECTS, CONTRIBUTIONS, STATUS] : [PROJECTS, STATUS];
  return (
    <Row gap={4} align="center" role="navigation" aria-label="Lingua">
      {entries.map(({ section, to, icon, label, short }) => (
        <NavItem
          key={section}
          to={to}
          icon={wide ? icon : undefined}
          label={wide ? label : short}
          current={here === section}
        />
      ))}
    </Row>
  );
}
