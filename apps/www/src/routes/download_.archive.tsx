import { canary, releases } from 'virtual:kroma-releases';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { ArchiveFilters } from '#site/components/archive/archive-filters.component';
import { ArchiveList } from '#site/components/archive/archive-list.component';
import { CanaryRuns } from '#site/components/archive/canary-runs.component';
import { useArchive } from '#site/components/archive/use-archive.hook';
import { BackLink } from '#site/components/back-link.component';
import { Container } from '#site/components/container.component';
import { docs, ProseLink } from '#site/components/download/links.component';
import { Lead, PageTitle } from '#site/components/title.component';
import type { BuildFilter } from '#site/lib/build-select';
import { getLocale } from '#site/lib/i18n';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/download_/archive')({
  head: () =>
    seo({
      lang: getLocale(),
      title: m.archive_head_title(),
      description: m.archive_hero_lead(),
      path: '/download/archive',
      card: 'download',
    }),
  component: ArchivePage,
});

function Top() {
  return (
    <header className="pb-10 pt-8 sm:pb-14">
      <PageTitle>{m.archive_hero_title()}</PageTitle>
      <Lead className="mt-6 sm:text-xl">
        {m.archive_hero_lead()} <ProseLink href={docs.releases}>{m.archive_on_github()}</ProseLink>
      </Lead>
    </header>
  );
}

function Runs({ filter }: Readonly<{ filter: BuildFilter }>) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <details className="mt-10" onToggle={(event) => setIsOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-semibold text-muted">{m.archive_ci_builds()}</summary>
      {isOpen && <CanaryRuns filter={filter} />}
    </details>
  );
}

function ArchivePage() {
  const archive = useArchive({ releases, canary });
  return (
    <Container className="pb-20 pt-10 sm:pb-28 sm:pt-16">
      <BackLink to="/download">{m.archive_back()}</BackLink>
      <Top />
      <ArchiveFilters {...archive} />
      <ArchiveList {...archive} />
      {archive.channel === 'canary' && <Runs filter={archive.filter} />}
    </Container>
  );
}
