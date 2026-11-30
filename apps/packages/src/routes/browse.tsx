import { SiteHeader } from '@kromatv/site-kit/site-header';
import { PageMain } from '@kromatv/ui/kit';
import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { createFileRoute } from '@tanstack/react-router';
import { InstallCard } from '#site/components/install-card.component';
import { ReleaseHeadline } from '#site/components/release-headline.component';
import { ReleaseList } from '#site/components/release-list.component';
import { SiteFooter } from '#site/components/site-footer.component';
import { getCatalog } from '#site/lib/get-catalog';
import { newestOf } from '#site/lib/release';

export const Route = createFileRoute('/browse')({
  loader: () => getCatalog(),
  component: Browse,
});

function Browse() {
  const { rows, repo, fetchedAt, source } = Route.useLoaderData();
  const [latest, ...latestOthers] = newestOf(rows, 'stable');
  const [canary, ...canaryOthers] = newestOf(rows, 'canary');
  const current = [latest, ...latestOthers, canary, ...canaryOthers].filter((r) => r !== undefined);
  const freshness = fetchedAt
    ? `catalog refreshed ${fetchedAt.slice(0, 16)}`
    : 'the release list is unavailable right now';

  return (
    <Box bg="bg" minH="100%">
      <SiteHeader title="Synology package source" />
      <PageMain>
        <Box px={28} py={32}>
          <Column gap={32} w="100%" maxW={1080} mx="auto">
            <Column gap={10}>
              <Text variant="h1">KROMA for Synology</Text>
              <Text color="textMuted">
                Self-hosted, direct-play HEVC media streaming for Synology DSM 7, on Intel, AMD and
                ARM (armv8) models. One package, no dependencies.
              </Text>
            </Column>

            <InstallCard url={source} />

            <Row gap={16} wrap align="stretch">
              {latest ? (
                <ReleaseHeadline label="Latest stable" release={latest} others={latestOthers} />
              ) : null}
              {canary ? (
                <ReleaseHeadline label="Canary" release={canary} others={canaryOthers} />
              ) : null}
            </Row>

            <ReleaseList releases={rows} current={current} />

            <Text color="textDim" variant="meta">
              {`Served from github.com/${repo} · ${freshness}`}
            </Text>
          </Column>
        </Box>
      </PageMain>
      <SiteFooter source={source} />
    </Box>
  );
}
